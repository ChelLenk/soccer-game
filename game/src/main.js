// Striker Five — boot and game loop. Owns the screen state (menu, match, pause,
// full time), turns match events into sound and confetti, routes mouse clicks to
// the buttons the renderer drew, and keeps the canvas fitted to the window. In
// screenshot mode (?shot=start|play|goal|end) the staged frame is frozen so the shot is
// deterministic.

import { DIFFICULTIES, TEAMS, VIEW } from './config.js';
import * as input from './input.js';
import { attachInput, endFrameInput, mouseClick, mousePosition, pausePressed, setViewTransform, wasPressed } from './input.js';
import { createMatch, startMatch, stepMatch } from './world.js';
import { burst, createParticles, drawFullTime, drawMatch, drawMenu, drawPause, stepParticles } from './render.js';
import { playCheer, playClick, playKick, playTackle, playWhistle, setCrowdLevel, startMenuMusic, stopMenuMusic, toggleMute, unlockAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

// Any script error is surfaced in the title so a headless check can see it.
window.addEventListener('error', (event) => {
  window.__gameError = String(event.message || event.error);
  document.title = `ERROR: ${window.__gameError}`;
});

attachInput(canvas);

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 7) || 7;

let screen = 'menu';
let match = null;
let ui = { homeIdx: 0, awayIdx: 1, diffIdx: 1 };
let clickables = [];
let particles = createParticles();
let paused = false;
let shotFrozen = false;

function newMatch() {
  match = createMatch({
    homeId: TEAMS[ui.homeIdx].id,
    awayId: TEAMS[ui.awayIdx].id,
    difficultyId: DIFFICULTIES[ui.diffIdx].id,
    seed: (Date.now() % 100000) + 13,
    autoPlay: false,
  });
  particles = createParticles();
}

function resize() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  const w = Math.floor(VIEW.width * scale);
  const h = Math.floor(VIEW.height * scale);
  canvas.width = w;
  canvas.height = h;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.style.left = `${(window.innerWidth - w) / 2}px`;
  canvas.style.top = `${(window.innerHeight - h) / 2}px`;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  setViewTransform(scale);
}
window.addEventListener('resize', resize);
resize();

function applyEvents(events) {
  for (const e of events) {
    if (e.type === 'whistle') playWhistle(e.blasts);
    else if (e.type === 'kick') playKick(e.power);
    else if (e.type === 'tackle') playTackle();
    else if (e.type === 'cheer') playCheer(e.big);
    else if (e.type === 'goal') {
      const gx = e.team === 0 ? 60 : 940;
      burst(particles, gx, 320, ['#fbbf24', '#ffffff', '#4ade80', '#38bdf8', '#f472b6'], 90, 320);
      if (statusEl) statusEl.textContent = `Goal! ${match.score[0]} - ${match.score[1]}`;
    } else if (e.type === 'fulltime') {
      screen = 'fulltime';
      stopMenuMusic();
      setCrowdLevel(0.02);
      if (statusEl) statusEl.textContent = `Full time: ${match.home.short} ${match.score[0]} - ${match.score[1]} ${match.away.short}`;
    }
  }
}

function handleClicks() {
  const click = mouseClick();
  if (!click) return;
  unlockAudio();
  for (const c of clickables) {
    if (click.x >= c.x && click.x <= c.x + c.w && click.y >= c.y && click.y <= c.y + c.h) {
      playClick();
      if (c.id === 'home') {
        ui.homeIdx = c.index;
        if (ui.awayIdx === ui.homeIdx) ui.awayIdx = (ui.awayIdx + 1) % TEAMS.length;
        newMatch();
      } else if (c.id === 'away') {
        ui.awayIdx = c.index;
        if (ui.homeIdx === ui.awayIdx) ui.homeIdx = (ui.homeIdx + 1) % TEAMS.length;
        newMatch();
      } else if (c.id === 'diff') {
        ui.diffIdx = c.index;
        newMatch();
      } else if (c.id === 'start' || c.id === 'again') startGame();
      else if (c.id === 'menu') toMenu();
      else if (c.id === 'resume') paused = false;
      else if (c.id === 'restart') { paused = false; startGame(); }
      else if (c.id === 'quit') { paused = false; toMenu(); }
      return;
    }
  }
  // A click on the pitch during play is a pass toward the cursor; the world
  // reads it through the input module, so nothing more is needed here.
}

function startGame() {
  unlockAudio();
  stopMenuMusic();
  newMatch();
  startMatch(match);
  screen = 'play';
  paused = false;
  setCrowdLevel(0.05);
}

function toMenu() {
  newMatch();
  screen = 'menu';
  setCrowdLevel(0.02);
  startMenuMusic();
}

// ---- boot ----

if (shotName) {
  const staged = stageShot(shotName, seed);
  screen = staged.screen;
  match = staged.match;
  ui = staged.ui;
  shotFrozen = true;
} else {
  newMatch();
  toMenu();
}

// Tiny debug handle for automated checks (screen name, live score, clock).
window.__striker = {
  screen: () => screen,
  score: () => (match ? [...match.score] : null),
  clock: () => (match ? match.timeLeft : null),
};

let last = performance.now();

function tick(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const mouse = mousePosition();

  if (wasPressed('KeyM')) toggleMute();

  if (screen === 'menu') {
    if (wasPressed('Enter')) startGame();
    handleClicks();
    clickables = drawMenu(ctx, ui, match, mouse);
  } else if (screen === 'play') {
    if (pausePressed() && match.mode === 'play') {
      paused = !paused;
      if (paused) playClick();
    }
    if (paused) {
      handleClicks();
      drawMatch(ctx, match, particles, mouse);
      clickables = drawPause(ctx, match, mouse);
    } else {
      if (!shotFrozen) {
        const events = stepMatch(match, input, dt);
        applyEvents(events);
      }
      drawMatch(ctx, match, particles, mouse);
      clickables = [];
    }
  } else if (screen === 'fulltime') {
    if (wasPressed('KeyR')) startGame();
    handleClicks();
    clickables = drawFullTime(ctx, match, mouse);
  }

  if (!shotFrozen) stepParticles(particles, dt);
  endFrameInput();
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
