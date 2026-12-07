// Striker Five — keyboard and mouse input. The game is played with both: WASD or
// arrows to run, Space to shoot, K/X to pass, L/C to slide-tackle, Shift to sprint,
// Q/Tab to switch player, P to pause; the mouse clicks menu buttons and clicks the
// pitch to pass toward that spot. This module only records raw state — the game
// decides what each press means on each screen.

import { VIEW } from './config.js';

const keysDown = new Set();
const pressed = new Set();
let mouseX = VIEW.width / 2;
let mouseY = VIEW.height / 2;
let mouseClicked = false;
let mouseClickedX = 0;
let mouseClickedY = 0;
let canvas = null;
let scale = 1;

// Tiny debug handle for automated checks: last click in logical coords.
window.__input = {
  click: () => (mouseClicked ? { x: mouseClickedX, y: mouseClickedY } : null),
  mouse: () => ({ x: mouseX, y: mouseY }),
};

export function attachInput(gameCanvas) {
  canvas = gameCanvas;
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keysDown.add(event.code);
    pressed.add(event.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    keysDown.delete(event.code);
  });
  window.addEventListener('blur', () => {
    keysDown.clear();
  });
  canvas.addEventListener('mousemove', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouseX = p.x;
    mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouseX = p.x;
    mouseY = p.y;
    mouseClicked = true;
    mouseClickedX = p.x;
    mouseClickedY = p.y;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

export function setViewTransform(s) {
  scale = s;
}

function toLogical(clientX, clientY) {
  // getBoundingClientRect already includes the canvas's on-screen offset, so
  // only the rect and the scale are needed to reach logical coords.
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left) / scale,
    y: (clientY - rect.top) / scale,
  };
}

export function isDown(code) {
  return keysDown.has(code);
}

// True only on the frame the key went down; the game loop clears these each frame.
export function wasPressed(code) {
  return pressed.has(code);
}

export function endFrameInput() {
  pressed.clear();
  mouseClicked = false;
}

export function moveVector() {
  let x = 0;
  let y = 0;
  if (isDown('KeyA') || isDown('ArrowLeft')) x -= 1;
  if (isDown('KeyD') || isDown('ArrowRight')) x += 1;
  if (isDown('KeyW') || isDown('ArrowUp')) y -= 1;
  if (isDown('KeyS') || isDown('ArrowDown')) y += 1;
  if (x !== 0 && y !== 0) {
    const inv = 1 / Math.hypot(x, y);
    x *= inv;
    y *= inv;
  }
  return { x, y };
}

export function sprinting() {
  return isDown('ShiftLeft') || isDown('ShiftRight');
}

export function shootPressed() {
  return wasPressed('Space') || wasPressed('KeyJ');
}

export function passPressed() {
  return wasPressed('KeyK') || wasPressed('KeyX');
}

export function tacklePressed() {
  return wasPressed('KeyL') || wasPressed('KeyC');
}

export function switchPressed() {
  return wasPressed('KeyQ') || wasPressed('Tab');
}

export function pausePressed() {
  return wasPressed('KeyP') || wasPressed('Escape');
}

export function confirmPressed() {
  return wasPressed('Enter') || wasPressed('Space');
}

export function mousePosition() {
  return { x: mouseX, y: mouseY };
}

export function mouseClick() {
  if (!mouseClicked) return null;
  return { x: mouseClickedX, y: mouseClickedY };
}
