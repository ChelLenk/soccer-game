// Striker Five — the screenshot scenes behind ?shot=start|play|goal|end. Each one
// plays the real match forward from a fresh kick-off with a fixed seed and a fixed
// step, both teams driven by the AI, so every frame is a genuine moment of a real
// game and the same seed always gives the same frame. Start shows the title menu
// over the teams in formation; play shows open play mid-match; goal freezes the
// celebration the moment the ball crosses the line; end shows the full-time
// screen after a match played to the whistle.

import { MATCH_SECONDS } from './config.js';
import { createMatch, resetPositions, startMatch, stepMatch } from './world.js';

const STEP = 1 / 60;
const PLAY_SECONDS = 52;

function autoInput() {
  return {
    moveVector: () => ({ x: 0, y: 0 }),
    sprinting: () => false,
    switchPressed: () => false,
    shootPressed: () => false,
    passPressed: () => false,
    tacklePressed: () => false,
    mousePosition: () => ({ x: 500, y: 320 }),
    mouseClick: () => null,
  };
}

// Run the match forward until `stop` is true or `maxSeconds` pass, both sides
// AI-controlled. Returns true when the stop condition was met.
function simulateUntil(match, stop, maxSeconds) {
  const input = autoInput();
  const steps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepMatch(match, input, STEP);
    if (stop(match)) return true;
  }
  return false;
}

function freshMatch(seed) {
  return createMatch({
    homeId: 'harbor', awayId: 'ember', difficultyId: 'pro',
    seed, autoPlay: true,
  });
}

// Build the match and screen for a named shot. Returns { screen, match, ui }.
export function stageShot(name, seed) {
  const ui = { homeIdx: 0, awayIdx: 1, diffIdx: 1 };
  if (name === 'play') {
    const match = freshMatch(seed ?? 7);
    startMatch(match);
    simulateUntil(match, () => false, PLAY_SECONDS);
    // Make sure the play frame is open play, not a celebration or restart.
    simulateUntil(match, (m) => m.mode === 'play', 10);
    return { screen: 'play', match, ui };
  }
  if (name === 'goal') {
    // Keep trying seeds until a goal is scored; the frame freezes the instant
    // the celebration starts, so the banner and the score are both visible.
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const match = freshMatch((seed ?? 7) + attempt * 31);
      startMatch(match);
      if (simulateUntil(match, (m) => m.mode === 'goal', MATCH_SECONDS + 60)) {
        return { screen: 'play', match, ui };
      }
    }
    // Fallback: a play frame, if no seed produced a goal in time.
    const match = freshMatch(seed ?? 7);
    startMatch(match);
    simulateUntil(match, () => false, PLAY_SECONDS);
    return { screen: 'play', match, ui };
  }
  if (name === 'end') {
    const match = freshMatch(seed ?? 7);
    startMatch(match);
    simulateUntil(match, (m) => m.mode === 'fulltime', MATCH_SECONDS + 120);
    return { screen: 'fulltime', match, ui };
  }
  // start: teams in formation behind the menu, ball on the centre spot.
  const match = freshMatch(seed ?? 7);
  resetPositions(match, 0);
  match.mode = 'countdown';
  match.countdown = 3;
  return { screen: 'menu', match, ui };
}
