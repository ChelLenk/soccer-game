// Striker Five — everything the eye sees: the striped pitch and its markings, the
// goals with nets, the players and the ball, the scoreboard and clock, the goal
// celebrations, and every menu screen. Canvas 2D only, system fonts only, so the
// game renders identically offline.

import { DIFFICULTIES, GOAL, GOALKEEPER_KIT, PITCH, TEAMS, VIEW } from './config.js';
import { matchClock, possessionPercent } from './world.js';

export function createParticles() {
  return [];
}

export function burst(particles, x, y, colors, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * speed;
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120,
      life: 0.9 + Math.random() * 0.7, age: 0, size: 3 + Math.random() * 4,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
}

export function stepParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.age += dt;
    p.vy += 420 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.age >= p.life) particles.splice(i, 1);
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx) {
  // Surround: dark stands green, then the striped mowed pitch.
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, '#0a2e16');
  g.addColorStop(1, '#071f0f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const stripes = 10;
  const sw = PITCH.width / stripes;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8f3d';
    ctx.fillRect(PITCH.left + i * sw, PITCH.top, sw + 1, PITCH.height);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.cx, PITCH.top);
  ctx.lineTo(PITCH.cx, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, goal boxes, arcs and corner arcs, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.left : PITCH.right;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 130), PITCH.cy - 150, 130, 300);
    ctx.strokeRect(Math.min(x0, x0 + dir * 56), PITCH.cy - 92, 56, 184);
    ctx.beginPath();
    ctx.arc(x0 + dir * 92, PITCH.cy, 62, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x0 + dir * 92, PITCH.cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const cx of [PITCH.left, PITCH.right]) {
    for (const cy of [PITCH.top, PITCH.bottom]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 12, cx === PITCH.left ? 0 : Math.PI / 2, cx === PITCH.left ? Math.PI / 2 : Math.PI);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.left - GOAL.depth : PITCH.right;
    // Net: pale grid inside the goal frame.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x0, GOAL.mouthTop, GOAL.depth, GOAL.height);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let x = x0; x <= x0 + GOAL.depth; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, GOAL.mouthTop);
      ctx.lineTo(x, GOAL.mouthBottom);
      ctx.stroke();
    }
    for (let y = GOAL.mouthTop; y <= GOAL.mouthBottom; y += 8) {
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + GOAL.depth, y);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(side === 0 ? PITCH.left : PITCH.right, GOAL.mouthTop, 5, 0, Math.PI * 2);
    ctx.arc(side === 0 ? PITCH.left : PITCH.right, GOAL.mouthBottom, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(side === 0 ? PITCH.left - 3 : PITCH.right - 3, GOAL.mouthTop - 3, 6, 6);
  }
}

function drawPlayer(ctx, p, team, active) {
  const kit = p.role === 'GK' ? GOALKEEPER_KIT : team.kit;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 11, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Sliding players stretch out low.
  if (p.slideTimer > 0) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.slideY, p.slideX));
    ctx.fillStyle = kit;
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = kit;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.faceX * 10, p.y + p.faceY * 10);
    ctx.stroke();
  }
  // Shirt number.
  ctx.fillStyle = p.role === 'GK' ? '#1c1917' : '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y + 0.5);
  // Active-player ring and marker.
  if (active) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 30);
    ctx.lineTo(p.x - 6, p.y - 40);
    ctx.lineTo(p.x + 6, p.y - 40);
    ctx.closePath();
    ctx.fill();
  }
  // Stamina flash when exhausted.
  if (p.stamina < 18 && p.controlled) {
    ctx.strokeStyle = 'rgba(239,68,68,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 21, 0, Math.PI * 2);
    ctx.stroke();
  }
}

const ballTrail = [];
export function drawBall(ctx, ball) {
  ballTrail.push({ x: ball.x, y: ball.y - ball.z });
  if (ballTrail.length > 9) ballTrail.shift();
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 240) {
    for (let i = 0; i < ballTrail.length; i += 1) {
      const t = ballTrail[i];
      ctx.globalAlpha = (i / ballTrail.length) * 0.25;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 8 * (i / ballTrail.length), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // Shadow stays on the grass; the ball rises above it when shot.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 6, 9 - Math.min(4, ball.z * 0.06), 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - ball.z;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(ball.x, by, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Spinning pentagon patches so the ball reads at speed.
  ctx.save();
  ctx.translate(ball.x, by);
  ctx.rotate(ball.spin);
  ctx.fillStyle = '#1e293b';
  for (let i = 0; i < 3; i += 1) {
    const a = (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 4.5, Math.sin(a) * 4.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawScoreboard(ctx, match) {
  const w = 460;
  const x = (VIEW.width - w) / 2;
  const y = 6;
  ctx.fillStyle = 'rgba(2,20,10,0.82)';
  roundRect(ctx, x, y, w, 40, 10);
  ctx.fill();
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Home chip + name + score.
  ctx.fillStyle = match.home.kit;
  roundRect(ctx, x + 10, y + 10, 18, 18, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.fillText(match.home.short, x + 34, y + 20);
  ctx.textAlign = 'center';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`${match.score[0]}  -  ${match.score[1]}`, VIEW.width / 2, y + 21);
  // Clock sits under the score, centred.
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText(match.away.short, x + w - 34, y + 20);
  ctx.fillStyle = match.away.kit;
  roundRect(ctx, x + w - 28, y + 10, 18, 18, 4);
  ctx.fill();
  // Clock sits under the score, centred.
  ctx.fillStyle = match.timeLeft <= 10 ? '#fca5a5' : '#fde68a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(match.mode === 'fulltime' ? 'FULL TIME' : matchClock(match), VIEW.width / 2, y + 52);
  // Slim possession bar under the board.
  const poss = possessionPercent(match, 0);
  ctx.fillStyle = 'rgba(2,20,10,0.7)';
  roundRect(ctx, x + 60, y + 62, w - 120, 7, 3);
  ctx.fill();
  ctx.fillStyle = match.home.kit;
  roundRect(ctx, x + 60, y + 62, (w - 120) * (poss / 100), 7, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(`POSSESSION ${poss}% — ${100 - poss}%   ·   SHOTS ${match.stats.shots[0]} — ${match.stats.shots[1]}`, VIEW.width / 2, y + 82);
}

function drawHud(ctx, match, mouse) {
  drawScoreboard(ctx, match);
  // Stamina bar for the active player.
  const p = match.active;
  const bx = 16;
  const by = VIEW.height - 34;
  ctx.fillStyle = 'rgba(2,20,10,0.75)';
  roundRect(ctx, bx, by, 190, 22, 8);
  ctx.fill();
  ctx.fillStyle = p.stamina > 25 ? '#4ade80' : '#f87171';
  roundRect(ctx, bx + 5, by + 5, 120 * (p.stamina / 100), 12, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`SPRINT  No.${p.number}`, bx + 132, by + 11);
  // Context hint, bottom right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '12px system-ui, sans-serif';
  const hint = match.ball.owner === p
    ? 'SPACE shoot · K pass · CLICK pass to cursor'
    : 'Q switch player · L slide tackle · SHIFT sprint';
  ctx.fillText(hint, VIEW.width - 16, VIEW.height - 22);
  // Pass-aim line from the carrier toward the mouse.
  if (match.ball.owner === p && match.mode === 'play') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(match.ball.x, match.ball.y);
    ctx.lineTo(mouse.x, mouse.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawCountdown(ctx, match) {
  const n = Math.ceil(match.countdown);
  ctx.fillStyle = 'rgba(2,20,10,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 110px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(n), VIEW.width / 2, VIEW.height / 2 - 20);
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(match.mode === 'countdown' && match.elapsed === 0 ? 'KICK-OFF' : 'PLAY RESUMES', VIEW.width / 2, VIEW.height / 2 + 60);
}

function drawGoalBanner(ctx, match) {
  const team = match.goalTeam === 0 ? match.home : match.away;
  const scorer = match.goalScorer;
  const pulse = 1 + Math.sin(match.goalTimer * 9) * 0.05;
  ctx.save();
  ctx.translate(VIEW.width / 2, VIEW.height / 2 - 40);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = team.kit;
  ctx.globalAlpha = 0.92;
  roundRect(ctx, -230, -58, 460, 116, 18);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 0, -12);
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(`${team.name}  ·  No. ${scorer ? scorer.number : '?'} finds the net`, 0, 32);
  ctx.restore();
}

function drawDeadBallNote(ctx, match) {
  const label = match.deadKind === 'throw' ? 'THROW-IN'
    : match.deadKind === 'corner' ? 'CORNER'
    : match.deadKind === 'goalkick' ? 'GOAL KICK' : 'DROP BALL';
  const team = match.deadTeam === 0 ? match.home : match.away;
  ctx.fillStyle = 'rgba(2,20,10,0.7)';
  roundRect(ctx, VIEW.width / 2 - 110, 96, 220, 30, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${label} — ${team.short}`, VIEW.width / 2, 111);
}

export function drawMatch(ctx, match, particles, mouse) {
  drawPitch(ctx);
  drawGoals(ctx);
  for (const team of [0, 1]) {
    for (const p of match.players[team]) {
      drawPlayer(ctx, p, team === 0 ? match.home : match.away, !match.autoPlay && p === match.active && match.mode === 'play');
    }
  }
  drawBall(ctx, match.ball);
  drawParticles(ctx, particles);
  drawHud(ctx, match, mouse);
  if (match.mode === 'countdown') drawCountdown(ctx, match);
  if (match.mode === 'goal') drawGoalBanner(ctx, match);
  if (match.mode === 'deadball') drawDeadBallNote(ctx, match);
}

// ---- menus ----

function button(ctx, x, y, w, h, label, opts, mouse) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.fillStyle = opts.selected ? '#fbbf24' : hover ? '#3f6212' : 'rgba(255,255,255,0.14)';
  roundRect(ctx, x, y, w, h, 9);
  ctx.fill();
  if (opts.border) {
    ctx.strokeStyle = opts.selected ? '#fde68a' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = opts.selected ? '#1c1917' : '#ffffff';
  ctx.font = `bold ${opts.font ?? 15}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  return { x, y, w, h, hover };
}

export function drawMenu(ctx, ui, match, mouse) {
  drawPitch(ctx);
  drawGoals(ctx);
  for (const team of [0, 1]) {
    for (const p of match.players[team]) drawPlayer(ctx, p, team === 0 ? match.home : match.away, false);
  }
  drawBall(ctx, match.ball);
  // Dim the pitch so the panel reads.
  ctx.fillStyle = 'rgba(2,20,10,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const panelX = 130;
  const panelW = VIEW.width - 260;
  ctx.fillStyle = 'rgba(3,32,16,0.94)';
  roundRect(ctx, panelX, 30, panelW, 580, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const cx = VIEW.width / 2;
  const clickables = [];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.fillText('STRIKER FIVE', cx, 88);
  ctx.fillStyle = '#ffffff';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('5-a-side soccer · two minutes, one winner · no offsides, just goals', cx, 126);

  // Team pickers.
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('YOUR TEAM', panelX + 40, 168);
  ctx.fillText('OPPONENT', panelX + 40, 248);
  const chipW = 158;
  const chipGap = 12;
  const chipsX = panelX + 40;
  for (let row = 0; row < 2; row += 1) {
    const y = row === 0 ? 182 : 262;
    const selected = row === 0 ? ui.homeIdx : ui.awayIdx;
    for (let i = 0; i < TEAMS.length; i += 1) {
      const t = TEAMS[i];
      const x = chipsX + i * (chipW + chipGap);
      const r = button(ctx, x, y, chipW, 46, t.name, { selected: i === selected, border: true }, mouse);
      // Kit swatch inside the chip.
      ctx.fillStyle = t.kit;
      ctx.beginPath();
      ctx.arc(x + 22, y + 23, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      clickables.push({ id: row === 0 ? 'home' : 'away', index: i, ...r });
    }
  }

  // Difficulty.
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('DIFFICULTY', panelX + 40, 342);
  for (let i = 0; i < DIFFICULTIES.length; i += 1) {
    const d = DIFFICULTIES[i];
    const x = chipsX + i * (chipW + chipGap);
    const r = button(ctx, x, 356, chipW, 46, d.label, { selected: i === ui.diffIdx, border: true }, mouse);
    clickables.push({ id: 'diff', index: i, ...r });
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(d.blurb, x + chipW / 2, 414);
  }

  // Start button.
  const start = button(ctx, cx - 150, 448, 300, 56, '▶  START MATCH', { selected: true, font: 22 }, mouse);
  clickables.push({ id: 'start', ...start });

  // Controls.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD / arrows move · SPACE shoot · K pass · L slide tackle · SHIFT sprint · Q switch player · P pause', cx, 538);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Mouse: click the pitch to pass toward the cursor · click any button above', cx, 562);
  ctx.fillText('First to the final whistle wins. A draw goes to the team with more shots on target.', cx, 584);
  return clickables;
}

export function drawFullTime(ctx, match, mouse) {
  drawPitch(ctx);
  drawGoals(ctx);
  ctx.fillStyle = 'rgba(2,20,10,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const panelX = 210;
  const panelW = VIEW.width - 420;
  ctx.fillStyle = 'rgba(3,32,16,0.95)';
  roundRect(ctx, panelX, 70, panelW, 500, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const cx = VIEW.width / 2;
  const clickables = [];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('FULL TIME', cx, 120);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(`${match.home.short}  ${match.score[0]} — ${match.score[1]}  ${match.away.short}`, cx, 178);
  const winner = match.score[0] > match.score[1] ? match.home
    : match.score[1] > match.score[0] ? match.away : null;
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillStyle = winner ? winner.kit === '#16a34a' ? '#4ade80' : '#fde68a' : '#ffffff';
  ctx.fillText(
    winner ? `${winner.name} take the win!` : 'Dead level — a draw after two breathless minutes.',
    cx, 222,
  );
  // Stats table.
  const rows = [
    ['Goals', match.score[0], match.score[1]],
    ['Shots', match.stats.shots[0], match.stats.shots[1]],
    ['Shots on target', match.stats.onTarget[0], match.stats.onTarget[1]],
    ['Passes completed', `${match.stats.completed[0]}/${match.stats.passes[0]}`, `${match.stats.completed[1]}/${match.stats.passes[1]}`],
    ['Tackles', match.stats.tackles[0], match.stats.tackles[1]],
    ['Possession', `${possessionPercent(match, 0)}%`, `${possessionPercent(match, 1)}%`],
  ];
  ctx.font = '16px system-ui, sans-serif';
  let y = 268;
  for (const [label, a, b] of rows) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.textAlign = 'left';
    ctx.fillText(label, panelX + 60, y);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(String(a), cx - 30, y);
    ctx.textAlign = 'left';
    ctx.fillText(String(b), cx + 30, y);
    y += 30;
  }
  const again = button(ctx, cx - 230, 470, 210, 52, '↻  PLAY AGAIN', { selected: true, font: 18 }, mouse);
  clickables.push({ id: 'again', ...again });
  const menu = button(ctx, cx + 20, 470, 210, 52, 'CHANGE TEAMS', { border: true, font: 18 }, mouse);
  clickables.push({ id: 'menu', ...menu });
  return clickables;
}

export function drawPause(ctx, match, mouse) {
  ctx.fillStyle = 'rgba(2,20,10,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  ctx.fillStyle = 'rgba(3,32,16,0.95)';
  roundRect(ctx, cx - 220, 190, 440, 260, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('PAUSED', cx, 240);
  ctx.fillStyle = '#ffffff';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(`${match.home.short} ${match.score[0]} — ${match.score[1]} ${match.away.short}  ·  ${matchClock(match)} left`, cx, 284);
  const clickables = [];
  const resume = button(ctx, cx - 190, 320, 180, 48, 'RESUME', { selected: true, font: 17 }, mouse);
  clickables.push({ id: 'resume', ...resume });
  const restart = button(ctx, cx + 10, 320, 180, 48, 'RESTART', { border: true, font: 17 }, mouse);
  clickables.push({ id: 'restart', ...restart });
  const quit = button(ctx, cx - 90, 384, 180, 40, 'QUIT TO MENU', { border: true, font: 15 }, mouse);
  clickables.push({ id: 'quit', ...quit });
  return clickables;
}
