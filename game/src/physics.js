// Striker Five — ball physics and pitch rules. The ball rolls with friction, can be
// lifted by a hard shot (its height z is visual and decides whether it clears the
// crossbar), is controlled by the player it touches, and knows when it has crossed
// a line: goal, throw-in, corner or goal kick.

import { BALL_RADIUS, GOAL, PITCH } from './config.js';

export const BALL_FRICTION = 1.05;
export const BALL_STOP = 6;
export const GRAVITY = 620;

export function createBall() {
  return { x: PITCH.cx, y: PITCH.cy, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: 0, spin: 0, looseTimer: 0 };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

export function kickBall(ball, tx, ty, speed, lift) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const dist = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  ball.vz = lift;
  ball.owner = null;
  ball.spin = speed * 0.02;
}

export function stepBall(ball, dt) {
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + o.faceX * 16;
    ball.y = o.y + o.faceY * 16;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    ball.looseTimer = 0;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const drag = Math.exp(-BALL_FRICTION * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  if (ballSpeed(ball) < BALL_STOP) {
    ball.vx = 0;
    ball.vy = 0;
  }
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= GRAVITY * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  ball.spin += ballSpeed(ball) * dt * 0.06;
  if (ballSpeed(ball) < BALL_STOP && ball.z === 0) ball.looseTimer += dt;
  else ball.looseTimer = 0;
}

// A player can take a loose ball when it is low enough and close enough.
export function canControl(ball, player) {
  if (ball.owner) return false;
  if (ball.z > 16) return false;
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  return dx * dx + dy * dy < 17 * 17;
}

export function takeControl(ball, player) {
  ball.owner = player;
  ball.lastTouch = player.team;
  player.hasBall = true;
}

export function releaseBall(ball) {
  if (ball.owner) ball.owner.hasBall = false;
  ball.owner = null;
}

export function inGoalMouth(y) {
  return y > GOAL.mouthTop && y < GOAL.mouthBottom;
}

// Returns 'home' | 'away' when the ball has crossed a goal line inside the mouth
// and under the bar, or null. Home defends the left goal, away the right one.
export function checkGoal(ball) {
  if (ball.z >= GOAL.crossbar) return null;
  if (ball.x < PITCH.left - 2 && inGoalMouth(ball.y)) return 'away';
  if (ball.x > PITCH.right + 2 && inGoalMouth(ball.y)) return 'home';
  return null;
}

// Where the ball left the pitch, and who touched it last, decides the restart.
// Returns null while the ball is in play.
export function checkOutOfBounds(ball) {
  const outLeft = ball.x < PITCH.left - 2;
  const outRight = ball.x > PITCH.right + 2;
  const outTop = ball.y < PITCH.top - 2;
  const outBottom = ball.y > PITCH.bottom + 2;
  if (!outLeft && !outRight && !outTop && !outBottom) return null;
  if ((outLeft || outRight) && inGoalMouth(ball.y)) return null; // handled as a goal
  if (outTop || outBottom) {
    return { kind: 'throw', team: 1 - ball.lastTouch, x: clamp(ball.x, PITCH.left + 30, PITCH.right - 30), y: outTop ? PITCH.top : PITCH.bottom };
  }
  // Over a goal line but outside the mouth: corner for the attackers, goal kick
  // for the defenders.
  if (outLeft) {
    if (ball.lastTouch === 1) return { kind: 'corner', team: 1, x: PITCH.left + 14, y: ball.y < PITCH.cy ? PITCH.top + 14 : PITCH.bottom - 14 };
    return { kind: 'goalkick', team: 0, x: PITCH.left + 120, y: ball.y < PITCH.cy ? PITCH.top + 130 : PITCH.bottom - 130 };
  }
  if (ball.lastTouch === 0) return { kind: 'corner', team: 0, x: PITCH.right - 14, y: ball.y < PITCH.cy ? PITCH.top + 14 : PITCH.bottom - 14 };
  return { kind: 'goalkick', team: 1, x: PITCH.right - 120, y: ball.y < PITCH.cy ? PITCH.top + 130 : PITCH.bottom - 130 };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
