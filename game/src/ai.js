// Striker Five — the brains. Every outfield player the human is not controlling gets
// its orders here: the ball carrier dribbles, passes under pressure and shoots in
// range; teammates spread into support spots; defenders chase, press and mark; the
// goalkeeper reads the ball and dives at shots. Difficulty tunes speed, reaction
// time and how often the AI picks the right option.

import { GOAL, PITCH } from './config.js';
import { ballSpeed } from './physics.js';

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function goalX(team) {
  return team === 0 ? PITCH.right : PITCH.left;
}

function ownGoalX(team) {
  return team === 0 ? PITCH.left : PITCH.right;
}

function nearestOpponent(player, match) {
  let best = null;
  let bestD = Infinity;
  for (const other of match.players[1 - player.team]) {
    const d = dist(player.x, player.y, other.x, other.y);
    if (d < bestD) {
      bestD = d;
      best = other;
    }
  }
  return { player: best, dist: bestD };
}

function nearestTeammateToBall(team, match, exclude) {
  let best = null;
  let bestD = Infinity;
  for (const p of match.players[team]) {
    if (p === exclude || p.role === 'GK') continue;
    const d = dist(p.x, p.y, match.ball.x, match.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// How open a teammate is for a pass: forward progress plus distance from markers.
function passScore(from, mate, match) {
  const dir = from.team === 0 ? 1 : -1;
  const forward = (mate.x - from.x) * dir;
  let marker = Infinity;
  for (const opp of match.players[1 - from.team]) {
    marker = Math.min(marker, dist(mate.x, mate.y, opp.x, opp.y));
  }
  return forward * 0.6 + marker * 1.4 + match.rng() * 30;
}

export function choosePassTarget(carrier, match) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of match.players[carrier.team]) {
    if (mate === carrier || mate.role === 'GK') continue;
    const s = passScore(carrier, mate, match);
    if (s > bestScore) {
      bestScore = s;
      best = mate;
    }
  }
  return best;
}

function shootTarget(shooter, match) {
  const gx = goalX(shooter.team);
  const gk = match.players[1 - shooter.team][0];
  // Aim at the corner farthest from the keeper, with a difficulty-sized error.
  const farCorner = gk.y > GOAL.cy ? GOAL.mouthTop + 16 : GOAL.mouthBottom - 16;
  const err = (match.rng() * 2 - 1) * match.difficulty.aiError;
  return { x: gx, y: clamp(farCorner + err, GOAL.mouthTop + 8, GOAL.mouthBottom - 8) };
}

function setMove(player, tx, ty, sprint) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) {
    player.moveX = 0;
    player.moveY = 0;
  } else {
    player.moveX = dx / d;
    player.moveY = dy / d;
  }
  player.sprint = !!sprint;
}

function decideCarrier(player, match) {
  const gx = goalX(player.team);
  const goalDist = dist(player.x, player.y, gx, GOAL.cy);
  const press = nearestOpponent(player, match);
  player.intent = null;
  // Shoot when in range; better sides pull the trigger more often, and a long
  // shot is always worth a try when the lane is open.
  const shootChance = goalDist < 330 ? 0.16 * match.difficulty.aiShot + 0.05
    : goalDist < 460 ? 0.03 : 0;
  if (shootChance > 0 && match.rng() < shootChance) {
    player.intent = { type: 'shoot', target: shootTarget(player, match) };
    return;
  }
  // Pass when a defender closes in, or when a teammate stands free upfield.
  const mate = choosePassTarget(player, match);
  if (mate && (press.dist < 100 ? match.rng() < 0.42 : match.rng() < 0.07)) {
    player.intent = { type: 'pass', target: mate };
    return;
  }
  // Otherwise dribble at the goal, steering infield off the touchlines and away
  // from the nearest marker instead of running into the corner.
  let tx = gx;
  let ty = GOAL.cy + (player.y - GOAL.cy) * 0.25;
  if (player.y < PITCH.top + 70 || player.y > PITCH.bottom - 70) ty = GOAL.cy;
  if (press.dist < 70 && press.player) {
    const away = player.y < press.player.y ? -1 : 1;
    ty += away * 90;
  }
  ty = clamp(ty, PITCH.top + 30, PITCH.bottom - 30);
  setMove(player, tx, ty, goalDist > 320);
}

function decideSupport(player, match) {
  // The intended receiver of a pass in flight runs to meet the ball.
  const pass = match.lastPass;
  if (pass && pass.receiver === player && match.elapsed < pass.deadline) {
    const ball = match.ball;
    setMove(player, ball.x + ball.vx * 0.35, ball.y + ball.vy * 0.35, true);
    return;
  }
  const dir = player.team === 0 ? 1 : -1;
  const ball = match.ball;
  // A support spot ahead of the ball, spread across the pitch by squad number.
  const lane = player.index % 2 === 0 ? 0.3 : 0.7;
  const tx = clamp(ball.x + dir * 150, PITCH.left + 40, PITCH.right - 40);
  const ty = PITCH.top + (PITCH.bottom - PITCH.top) * lane;
  const anchorX = player.role === 'DF'
    ? clamp(ball.x - dir * 120, PITCH.left + 50, PITCH.right - 50)
    : tx;
  setMove(player, anchorX, ty, false);
}

function decideDefence(player, match, chaser) {
  const ball = match.ball;
  if (player === chaser) {
    // Chase the carrier, aiming a step ahead of it.
    const carrier = ball.owner;
    const lead = carrier ? 0.25 : 0;
    setMove(player, ball.x + (carrier ? carrier.vx * lead : 0), ball.y + (carrier ? carrier.vy * lead : 0), true);
    if (carrier && dist(player.x, player.y, carrier.x, carrier.y) < 30 && player.slideCooldown <= 0) {
      player.intent = { type: 'tackle' };
    }
    return;
  }
  // Everyone else falls back toward their shape, shifted toward the ball.
  const shiftX = (ball.x - PITCH.cx) * 0.35;
  const shiftY = (ball.y - PITCH.cy) * 0.3;
  setMove(player, clamp(player.homeX + shiftX, PITCH.left + 30, PITCH.right - 30), clamp(player.homeY + shiftY, PITCH.top + 30, PITCH.bottom - 30), false);
}

function decideGoalkeeper(player, match) {
  const ball = match.ball;
  const gx = ownGoalX(player.team);
  const lineX = player.team === 0 ? gx + 16 : gx - 16;
  player.intent = null;
  // A shot is coming at us: dive to the intercept point on the goal line.
  const incoming = !ball.owner && ballSpeed(ball) > 300 &&
    ((player.team === 0 && ball.vx < 0) || (player.team === 1 && ball.vx > 0));
  if (incoming) {
    const t = (lineX - ball.x) / (ball.vx || 1);
    const iy = clamp(ball.y + ball.vy * t, GOAL.mouthTop - 10, GOAL.mouthBottom + 10);
    setMove(player, lineX, iy, true);
    return;
  }
  // Otherwise hold the line, tracking the ball's height, and rush out only when
  // a loose ball dies close in front of goal.
  if (!ball.owner && dist(ball.x, ball.y, gx, GOAL.cy) < 170 && ballSpeed(ball) < 160) {
    setMove(player, ball.x, ball.y, true);
    return;
  }
  // When an opponent carries the ball in the attacking third, shade toward the
  // far post: that is where the shot is going, and a keeper standing on the
  // ball's line is beaten before the shot is taken.
  let ty = clamp(ball.y, GOAL.mouthTop + 20, GOAL.mouthBottom - 20);
  if (ball.owner && ball.owner.team !== player.team && dist(ball.x, ball.y, gx, GOAL.cy) < 380) {
    const farCorner = ball.y < GOAL.cy ? GOAL.mouthBottom - 20 : GOAL.mouthTop + 20;
    ty = clamp(ball.y * 0.45 + farCorner * 0.55, GOAL.mouthTop + 15, GOAL.mouthBottom - 15);
  }
  const tx = lineX + (player.team === 0 ? 1 : -1) * Math.min(50, Math.abs(ball.x - gx) * 0.12);
  setMove(player, tx, ty, false);
}

function decideLooseBall(player, match, chaser) {
  if (player === chaser) {
    // Chase where the ball will be, not where it is, so passes get met.
    setMove(player, match.ball.x + match.ball.vx * 0.3, match.ball.y + match.ball.vy * 0.3, true);
  } else {
    decideDefence(player, match, null);
  }
}

// One decision tick for a single AI player. Movement targets are recomputed every
// tick; the intent (pass / shoot / tackle) fires once and is cleared by the world.
export function decidePlayer(player, match) {
  const ball = match.ball;
  if (player.role === 'GK') {
    decideGoalkeeper(player, match);
    return;
  }
  if (ball.owner) {
    if (ball.owner === player) decideCarrier(player, match);
    else if (ball.owner.team === player.team) decideSupport(player, match);
    else {
      const chaser = nearestTeammateToBall(player.team, match, null);
      const second = match.players[player.team].filter((p) => p !== chaser && p.role !== 'GK')
        .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))[0];
      if (player === chaser || player === second) decideDefence(player, match, chaser);
      else decideDefence(player, match, null);
    }
    return;
  }
  // A loose ball is chased by the nearest player of each team — unless a pass
  // is in flight, in which case its intended receiver is the chaser, so passes
  // get met instead of watched.
  const livePass = match.lastPass && match.elapsed < match.lastPass.deadline ? match.lastPass.receiver : null;
  const chaser = livePass && livePass.team === player.team
    ? livePass
    : nearestTeammateToBall(player.team, match, null);
  decideLooseBall(player, match, chaser);
}
