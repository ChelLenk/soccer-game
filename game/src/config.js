// Striker Five — shared constants: pitch geometry, fictional clubs, difficulties.
// Nothing here is copied from any other game; every club name and colour is invented.

export const VIEW = { width: 1000, height: 640 };

export const PITCH = {
  left: 40, top: 40, right: 960, bottom: 600,
  get width() { return this.right - this.left; },
  get height() { return this.bottom - this.top; },
  get cx() { return (this.left + this.right) / 2; },
  get cy() { return (this.top + this.bottom) / 2; },
};

export const GOAL = {
  mouthTop: 250, mouthBottom: 390, depth: 30, crossbar: 46,
  get cy() { return (this.mouthTop + this.mouthBottom) / 2; },
  get height() { return this.mouthBottom - this.mouthTop; },
};

export const MATCH_SECONDS = 120;
export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 8;

export const TEAMS = [
  { id: 'harbor', name: 'Harbor City', short: 'HBR', kit: '#2563eb', trim: '#bfdbfe', text: '#ffffff' },
  { id: 'ember', name: 'Ember Town', short: 'EMB', kit: '#dc2626', trim: '#fecaca', text: '#ffffff' },
  { id: 'golden', name: 'Golden Vale', short: 'GLD', kit: '#16a34a', trim: '#fde68a', text: '#ffffff' },
  { id: 'mistral', name: 'Mistral Coast', short: 'MIS', kit: '#0d9488', trim: '#99f6e4', text: '#ffffff' },
];

export const GOALKEEPER_KIT = '#eab308';

export const DIFFICULTIES = [
  { id: 'amateur', label: 'Amateur', blurb: 'Relaxed defending, gentle shots', aiSpeed: 0.8, aiReact: 1.15, aiError: 34, aiShot: 0.55, playerSpeed: 1.06 },
  { id: 'pro', label: 'Pro', blurb: 'Even contest, sharp passing', aiSpeed: 0.95, aiReact: 0.8, aiError: 20, aiShot: 0.75, playerSpeed: 1.0 },
  { id: 'legend', label: 'Legend', blurb: 'Relentless press, ruthless finishing', aiSpeed: 1.1, aiReact: 0.55, aiError: 10, aiShot: 0.92, playerSpeed: 0.97 },
];

export function teamById(id) {
  return TEAMS.find((t) => t.id === id) ?? TEAMS[0];
}

export function difficultyById(id) {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1];
}

// Base formation for the side attacking to the right (x grows toward its goal).
// Roles: GK, DF, DF, FW, FW — a 5-a-side shape with two at the back and two up top.
export const FORMATION = [
  { role: 'GK', x: 0.06, y: 0.5 },
  { role: 'DF', x: 0.26, y: 0.26 },
  { role: 'DF', x: 0.26, y: 0.74 },
  { role: 'FW', x: 0.46, y: 0.34 },
  { role: 'FW', x: 0.46, y: 0.66 },
];

export const PLAYER_NUMBERS = [1, 2, 4, 9, 10];
