// Striker Five — the match itself. Holds every player and the ball, runs the clock,
// and owns the match states: countdown, open play, goal celebration, dead-ball
// restarts (throw-in, corner, goal kick) and full time. The AI module decides what
// computer players do; this module moves everyone, applies tackles, passes and
// shots, and reports what happened as events the main loop turns into sound and
// banners.

import { FORMATION, GOAL, MATCH_SECONDS, PITCH, PLAYER_NUMBERS, PLAYER_RADIUS, difficultyById, teamById } from './config.js';
import { ballSpeed, checkGoal, checkOutOfBounds, createBall, kickBall, releaseBall, stepBall, takeControl } from './physics.js';
import { choosePassTarget, decidePlayer } from './ai.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makePlayer(team, slot, homeX, homeY) {
  return {
    team, role: slot.role, index: FORMATION.indexOf(slot),
    number: PLAYER_NUMBERS[FORMATION.indexOf(slot)],
    x: homeX, y: homeY, homeX, homeY,
    vx: 0, vy: 0, faceX: team === 0 ? 1 : -1, faceY: 0,
    moveX: 0, moveY: 0, sprint: false, stamina: 100,
    slideTimer: 0, slideCooldown: 0, slideX: 0, slideY: 0, stumble: 0,
    hasBall: false, controlled: false, thinkTimer: 0, intent: null,
    passDeadline: 0, passReceiver: null,
  };
}

export function createMatch(opts) {
  const home = teamById(opts.homeId);
  const away = teamById(opts.awayId);
  const difficulty = difficultyById(opts.difficultyId);
  const rng = mulberry32(opts.seed ?? 20261207);
  const players = [[], []];
  for (let t = 0; t < 2; t += 1) {
    for (const slot of FORMATION) {
      const fx = PITCH.left + slot.x * PITCH.width;
      const x = t === 0 ? fx : PITCH.right - (fx - PITCH.left);
      const y = PITCH.top + slot.y * PITCH.height;
      players[t].push(makePlayer(t, slot, x, y));
    }
  }
  return {
    home, away, difficulty, rng,
    autoPlay: !!opts.autoPlay,
    players,
    ball: createBall(),
    mode: 'countdown',
    countdown: 3,
    goalTimer: 0,
    deadTimer: 0,
    deadKind: null,
    deadTeam: 0,
    deadX: 0, deadY: 0,
    score: [0, 0],
    timeLeft: MATCH_SECONDS,
    elapsed: 0,
    active: players[0][3],
    goalScorer: null,
    goalTeam: 0,
    lastPass: null,
    stats: {
      shots: [0, 0], onTarget: [0, 0],
      passes: [0, 0], completed: [0, 0],
      tackles: [0, 0], possession: [0, 0],
    },
    events: [],
  };
}

export function resetPositions(match, kickoffTeam) {
  for (let t = 0; t < 2; t += 1) {
    for (const p of match.players[t]) {
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = 0;
      p.vy = 0;
      p.stumble = 0;
      p.slideTimer = 0;
      p.hasBall = false;
      p.faceX = t === 0 ? 1 : -1;
      p.faceY = 0;
    }
  }
  match.ball = createBall();
  const kicker = match.players[kickoffTeam][3];
  kicker.x = PITCH.cx - (kickoffTeam === 0 ? 26 : -26);
  kicker.y = PITCH.cy;
  match.ball.x = PITCH.cx;
  match.ball.y = PITCH.cy;
  takeControl(match.ball, kicker);
  match.active = kickoffTeam === 0 ? kicker : match.players[0][3];
}

export function startMatch(match) {
  match.score = [0, 0];
  match.timeLeft = MATCH_SECONDS;
  match.elapsed = 0;
  match.stats = { shots: [0, 0], onTarget: [0, 0], passes: [0, 0], completed: [0, 0], tackles: [0, 0], possession: [0, 0] };
  match.goalScorer = null;
  resetPositions(match, 0);
  match.mode = 'countdown';
  match.countdown = 3;
  match.events.push({ type: 'whistle', blasts: 1 });
}

// ---- actions ----

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function doPass(match, player, target) {
  const ball = match.ball;
  if (ball.owner !== player) return false;
  const isPlayer = target && typeof target.x === 'number' && target.role !== undefined;
  const speed = isPlayer ? 480 : 380;
  // Lead the receiver, but never aim a pass out of the pitch or into the goal:
  // a pass is not a shot, so its target stays inside the lines.
  const tx = clamp(isPlayer ? target.x + target.vx * 0.32 : target.x, PITCH.left + 12, PITCH.right - 12);
  const ty = clamp(isPlayer ? target.y + target.vy * 0.32 : target.y, PITCH.top + 12, PITCH.bottom - 12);
  match.stats.passes[player.team] += 1;
  match.lastKicker = player;
  match.lastPass = { receiver: isPlayer ? target : null, deadline: match.elapsed + 1.4 };
  if (isPlayer) {
    player.passReceiver = target;
    player.passDeadline = match.elapsed + 1.4;
  }
  releaseBall(ball);
  kickBall(ball, tx, ty, speed, 0);
  ball.lastTouch = player.team;
  match.events.push({ type: 'kick', power: 0.45 });
  return true;
}

export function doShoot(match, player, target) {
  const ball = match.ball;
  if (ball.owner !== player) return false;
  const gx = player.team === 0 ? PITCH.right : PITCH.left;
  const goalDist = Math.hypot(gx - player.x, GOAL.cy - player.y);
  const speed = 450 + Math.min(150, goalDist * 0.4);
  match.stats.shots[player.team] += 1;
  match.lastKicker = player;
  if (target.y > GOAL.mouthTop && target.y < GOAL.mouthBottom) match.stats.onTarget[player.team] += 1;
  releaseBall(ball);
  kickBall(ball, target.x, target.y, speed, 120 + match.rng() * 90);
  ball.lastTouch = player.team;
  match.events.push({ type: 'kick', power: 1 });
  return true;
}

export function doTackle(match, player) {
  if (player.slideCooldown > 0 || player.slideTimer > 0) return false;
  const ball = match.ball;
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const d = Math.hypot(dx, dy) || 1;
  player.slideTimer = 0.3;
  player.slideX = dx / d;
  player.slideY = dy / d;
  player.slideCooldown = 1.4;
  player.stamina = Math.max(0, player.stamina - 10);
  match.stats.tackles[player.team] += 1;
  match.events.push({ type: 'tackle' });
  return true;
}

// ---- internal helpers ----

function nearestPlayer(match, team, x, y, excludeGk) {
  let best = null;
  let bestD = Infinity;
  for (const p of match.players[team]) {
    if (excludeGk && p.role === 'GK') continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function awardGoal(match, team) {
  match.score[team] += 1;
  match.goalTeam = team;
  match.goalScorer = match.lastKicker ?? match.players[team][4];
  match.mode = 'goal';
  match.goalTimer = 2.8;
  releaseBall(match.ball);
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.events.push({ type: 'goal', team });
  match.events.push({ type: 'cheer', big: true });
  match.events.push({ type: 'whistle', blasts: 1 });
}

function startDeadBall(match, kind, team, x, y) {
  match.mode = 'deadball';
  match.deadKind = kind;
  match.deadTeam = team;
  match.deadX = x;
  match.deadY = y;
  match.deadTimer = 0.9;
  releaseBall(match.ball);
  match.ball.x = x;
  match.ball.y = y;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.vz = 0;
  match.ball.z = 0;
}

function finishDeadBall(match) {
  const taker = nearestPlayer(match, match.deadTeam, match.deadX, match.deadY, match.deadKind !== 'goalkick');
  if (taker) {
    taker.x = match.deadX;
    taker.y = match.deadY;
    taker.faceX = match.deadTeam === 0 ? 1 : -1;
    takeControl(match.ball, taker);
    if (match.deadTeam === 0) match.active = taker;
  }
  match.mode = 'play';
}

function updateActivePlayer(match) {
  const home = match.players[0];
  const ball = match.ball;
  if (ball.owner && ball.owner.team === 0) {
    match.active = ball.owner;
    return;
  }
  let best = null;
  let bestD = Infinity;
  for (const p of home) {
    if (p.role === 'GK') continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best && best !== match.active) {
    const curD = Math.hypot(match.active.x - ball.x, match.active.y - ball.y);
    if (bestD < curD - 50) match.active = best;
  }
}

function cycleActivePlayer(match) {
  const outfield = match.players[0].filter((p) => p.role !== 'GK')
    .sort((a, b) => Math.hypot(a.x - match.ball.x, a.y - match.ball.y) - Math.hypot(b.x - match.ball.x, b.y - match.ball.y));
  const idx = outfield.indexOf(match.active);
  match.active = outfield[(idx + 1) % outfield.length];
}

function movePlayer(match, p, dt) {
  if (p.stumble > 0) {
    p.stumble -= dt;
    p.vx *= 0.9;
    p.vy *= 0.9;
  } else if (p.slideTimer > 0) {
    p.slideTimer -= dt;
    p.vx = p.slideX * 430;
    p.vy = p.slideY * 430;
  } else {
    const base = p.hasBall ? 178 : 182;
    const factor = p.team === 0 ? match.difficulty.playerSpeed : match.difficulty.aiSpeed;
    let speed = base * factor;
    const wantSprint = p.sprint && p.stamina > 12;
    if (wantSprint) {
      speed *= 1.38;
      // A diving keeper gets an extra burst: that is the only way to reach a
      // far-corner shot in time.
      if (p.role === 'GK') speed *= 1.3;
      p.stamina = Math.max(0, p.stamina - 26 * dt);
    } else {
      p.stamina = Math.min(100, p.stamina + 14 * dt);
    }
    const tx = p.moveX * speed;
    const ty = p.moveY * speed;
    p.vx += (tx - p.vx) * Math.min(1, 12 * dt);
    p.vy += (ty - p.vy) * Math.min(1, 12 * dt);
    if (Math.hypot(p.moveX, p.moveY) > 0.1) {
      p.faceX = p.moveX;
      p.faceY = p.moveY;
    }
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = Math.max(PITCH.left + 12, Math.min(PITCH.right - 12, p.x));
  p.y = Math.max(PITCH.top + 12, Math.min(PITCH.bottom - 12, p.y));
  if (p.slideCooldown > 0) p.slideCooldown -= dt;
}

function separatePlayers(match) {
  const all = [...match.players[0], ...match.players[1]];
  for (let i = 0; i < all.length; i += 1) {
    for (let j = i + 1; j < all.length; j += 1) {
      const a = all[i];
      const b = all[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function tryPickups(match) {
  const ball = match.ball;
  if (ball.owner) return;
  const speed = ballSpeed(ball);
  const livePass = match.lastPass && match.elapsed < match.lastPass.deadline ? match.lastPass.receiver : null;
  // The intended receiver gets first shout at a driven pass; anyone else can
  // only cut it once it has slowed down, so a crisp pass beats the press.
  const order = [];
  if (livePass) order.push(livePass);
  for (const team of [0, 1]) for (const p of match.players[team]) if (p !== livePass) order.push(p);
  for (const p of order) {
    if (speed > 320 && p !== livePass) continue;
    const reach = p.slideTimer > 0 ? 24 : 17;
    // A keeper can claim a ball at chest height; an outfielder only a low one,
    // so rising shots still beat a flat-footed defence.
    const catchHeight = p.role === 'GK' ? 42 : 16;
    const dx = ball.x - p.x;
    const dy = ball.y - p.y;
    if (ball.z <= catchHeight && dx * dx + dy * dy < reach * reach) {
      takeControl(ball, p);
      if (p.team === 0) match.active = p;
      return;
    }
  }
}

function reactiveGoalkeeper(match) {
  // A shot crosses the box in a third of a second, far faster than any think
  // tick, so the keeper reads it every frame: when a fast loose ball is flying
  // at their goal, dive for where it will cross the line.
  const ball = match.ball;
  if (ball.owner || ballSpeed(ball) < 300) return;
  for (const team of [0, 1]) {
    const gk = match.players[team][0];
    const towardGoal = (team === 0 && ball.vx < 0) || (team === 1 && ball.vx > 0);
    if (!towardGoal) continue;
    const lineX = team === 0 ? PITCH.left + 16 : PITCH.right - 16;
    const t = (lineX - ball.x) / (ball.vx || 1);
    if (t <= 0 || t > 1.2) continue;
    const iy = Math.max(GOAL.mouthTop - 10, Math.min(GOAL.mouthBottom + 10, ball.y + ball.vy * t));
    const dx = lineX - gk.x;
    const dy = iy - gk.y;
    const d = Math.hypot(dx, dy);
    if (d < 6) continue;
    gk.moveX = dx / d;
    gk.moveY = dy / d;
    gk.sprint = true;
    gk.faceX = dx / d;
    gk.faceY = dy / d;
  }
}

function trySlideSteal(match) {
  const ball = match.ball;
  if (!ball.owner) return;
  const carrier = ball.owner;
  for (const p of match.players[1 - carrier.team]) {
    if (p.slideTimer <= 0) continue;
    const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
    if (d < 26) {
      releaseBall(ball);
      const away = carrier.team === 0 ? 1 : -1;
      kickBall(ball, ball.x + away * 40, ball.y + (match.rng() - 0.5) * 160, 150, 20);
      ball.lastTouch = p.team;
      carrier.stumble = 0.45;
      p.slideTimer = 0;
      match.events.push({ type: 'tackle' });
      return;
    }
  }
}

// ---- the per-frame step ----

export function stepMatch(match, input, dt) {
  match.events.length = 0;
  if (match.mode === 'countdown') {
    match.countdown -= dt;
    if (match.countdown <= 0) {
      match.mode = 'play';
      match.events.push({ type: 'whistle', blasts: 1 });
    }
    return match.events;
  }
  if (match.mode === 'goal') {
    match.goalTimer -= dt;
    for (const team of [0, 1]) for (const p of match.players[team]) movePlayer(match, p, dt * 0.2);
    if (match.goalTimer <= 0) {
      resetPositions(match, 1 - match.goalTeam);
      match.mode = 'countdown';
      match.countdown = 1.4;
    }
    return match.events;
  }
  if (match.mode === 'deadball') {
    match.deadTimer -= dt;
    if (match.deadTimer <= 0) finishDeadBall(match);
    return match.events;
  }
  if (match.mode !== 'play') return match.events;

  match.timeLeft -= dt;
  match.elapsed += dt;
  if (match.timeLeft <= 0) {
    match.timeLeft = 0;
    match.mode = 'fulltime';
    releaseBall(match.ball);
    match.events.push({ type: 'whistle', blasts: 3 });
    match.events.push({ type: 'fulltime' });
    return match.events;
  }

  const ball = match.ball;
  if (ball.owner) match.stats.possession[ball.owner.team] += dt;

  // Human input drives the active player; everyone else thinks on a timer.
  const human = match.autoPlay ? null : match.active;
  for (const team of [0, 1]) {
    for (const p of match.players[team]) {
      p.controlled = p === human;
      if (p === human) {
        const mv = input.moveVector();
        p.moveX = mv.x;
        p.moveY = mv.y;
        p.sprint = input.sprinting();
        if (input.switchPressed()) cycleActivePlayer(match);
        if (ball.owner === p) {
          if (input.shootPressed()) {
            const mouse = input.mousePosition();
            const gx = p.team === 0 ? PITCH.right : PITCH.left;
            const aimY = mouse.y > GOAL.mouthTop - 60 && mouse.y < GOAL.mouthBottom + 60
              ? mouse.y
              : (GOAL.cy + (match.rng() - 0.5) * 90);
            doShoot(match, p, { x: gx, y: aimY });
          } else if (input.passPressed() || input.mouseClick()) {
            const click = input.mouseClick();
            if (click && click.y > PITCH.top - 20 && click.y < PITCH.bottom + 20) {
              doPass(match, p, { x: click.x, y: click.y });
            } else {
              const mate = choosePassTarget(p, match);
              if (mate) doPass(match, p, mate);
            }
          }
        } else if (input.tacklePressed()) {
          doTackle(match, p);
        }
      } else {
        p.thinkTimer -= dt;
        if (p.thinkTimer <= 0) {
          // Goalkeepers re-read the play twice as often: a shot crosses the
          // box in half a second, so a keeper thinking once a second never dives.
          const gkFactor = p.role === 'GK' ? 0.45 : 1;
          p.thinkTimer = match.difficulty.aiReact * (0.7 + match.rng() * 0.6) * gkFactor;
          decidePlayer(p, match);
          if (p.intent) {
            if (p.intent.type === 'pass' && ball.owner === p) doPass(match, p, p.intent.target);
            else if (p.intent.type === 'shoot' && ball.owner === p) doShoot(match, p, p.intent.target);
            else if (p.intent.type === 'tackle') doTackle(match, p);
            p.intent = null;
          }
        }
      }
    }
  }

  for (const team of [0, 1]) for (const p of match.players[team]) movePlayer(match, p, dt);
  reactiveGoalkeeper(match);
  separatePlayers(match);
  trySlideSteal(match);
  stepBall(ball, dt);
  tryPickups(match);

  // Pass completion: the intended receiver took it shortly after the pass.
  for (const team of [0, 1]) {
    for (const p of match.players[team]) {
      if (p.passReceiver && ball.owner === p.passReceiver && match.elapsed < p.passDeadline) {
        match.stats.completed[p.team] += 1;
        p.passReceiver = null;
      }
      if (p.passReceiver && match.elapsed >= p.passDeadline) p.passReceiver = null;
    }
  }

  const goal = checkGoal(ball);
  if (goal) {
    awardGoal(match, goal === 'home' ? 0 : 1);
    return match.events;
  }

  // Over the bar and behind the goal: a goal kick for the defending side.
  if (ball.x < PITCH.left - GOAL.depth - 4) {
    startDeadBall(match, 'goalkick', 0, PITCH.left + 130, ball.y < PITCH.cy ? PITCH.top + 140 : PITCH.bottom - 140);
    return match.events;
  }
  if (ball.x > PITCH.right + GOAL.depth + 4) {
    startDeadBall(match, 'goalkick', 1, PITCH.right - 130, ball.y < PITCH.cy ? PITCH.top + 140 : PITCH.bottom - 140);
    return match.events;
  }

  const out = checkOutOfBounds(ball);
  if (out) {
    startDeadBall(match, out.kind, out.team, out.x, out.y);
    match.events.push({ type: 'whistle', blasts: 1 });
    return match.events;
  }

  // A dead ball nobody can reach: drop it back at the centre spot.
  if (ball.looseTimer > 3.5) {
    startDeadBall(match, 'drop', nearestPlayer(match, 0, ball.x, ball.y, true).team, PITCH.cx, PITCH.cy);
    return match.events;
  }

  if (!match.autoPlay) updateActivePlayer(match);
  return match.events;
}

export function matchClock(match) {
  const total = Math.max(0, Math.ceil(match.timeLeft));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function possessionPercent(match, team) {
  const total = match.stats.possession[0] + match.stats.possession[1];
  if (total < 1) return team === 0 ? 50 : 50;
  return Math.round((match.stats.possession[team] / total) * 100);
}
