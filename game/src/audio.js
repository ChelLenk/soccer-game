// Striker Five — every sound is synthesised live with WebAudio. No audio files ship
// with the game: whistles, kicks, crowd cheers and a quiet menu tune are all built
// from oscillators and filtered noise, so the game stays fully offline.

let ctx = null;
let crowdGain = null;
let muted = false;
let musicTimer = null;

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  // A looping crowd bed: brown-ish noise through a low-pass, very quiet, with slow
  // random swells so the stadium feels alive even between whistles.
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i += 1) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  crowdGain = ctx.createGain();
  crowdGain.gain.value = 0.0;
  noise.connect(filter).connect(crowdGain).connect(ctx.destination);
  noise.start();
  return ctx;
}

function tone(freq, dur, type, vol, when = 0, slideTo = null) {
  const c = ensureContext();
  if (!c || muted) return;
  const t0 = c.currentTime + when;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, filterFreq, when = 0, sweepTo = null) {
  const c = ensureContext();
  if (!c || muted) return;
  const t0 = c.currentTime + when;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buffer = c.createBuffer(1, len, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(filterFreq, t0);
  if (sweepTo !== null) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
  filter.Q.value = 0.8;
  const gain = c.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(c.destination);
  src.start(t0);
}

export function unlockAudio() {
  ensureContext();
}

export function setCrowdLevel(level) {
  if (!ctx || !crowdGain) return;
  crowdGain.gain.linearRampToValueAtTime(muted ? 0 : level, ctx.currentTime + 0.6);
}

export function playClick() {
  tone(660, 0.07, 'triangle', 0.12);
}

export function playKick(power) {
  // A soft thump: a low sine dropping fast, plus a short noise tick for the boot.
  tone(150, 0.12, 'sine', 0.25 + power * 0.3, 0, 55);
  noiseBurst(0.05, 0.12 + power * 0.1, 900);
}

export function playBounce() {
  tone(120, 0.06, 'sine', 0.1, 0, 70);
}

export function playWhistle(blasts) {
  // Pea-whistle warble: a 2350 Hz tone wobbling, one blast per count.
  for (let i = 0; i < blasts; i += 1) {
    const base = i * 0.42;
    tone(2350, 0.32, 'square', 0.06, base);
    tone(2420, 0.32, 'square', 0.05, base + 0.03);
    tone(2350, 0.12, 'square', 0.06, base + 0.32);
  }
}

export function playCheer(big) {
  // The crowd erupts: a wide noise swell that rises, holds, then fades.
  noiseBurst(big ? 2.6 : 1.4, big ? 0.5 : 0.28, 700, 0, 1600);
  noiseBurst(big ? 2.2 : 1.1, big ? 0.3 : 0.16, 1400, 0.12, 2600);
  tone(523, 0.5, 'triangle', 0.05, 0.05);
  tone(659, 0.5, 'triangle', 0.05, 0.1);
  tone(784, 0.7, 'triangle', 0.06, 0.15);
}

export function playGroan() {
  noiseBurst(0.9, 0.16, 420, 0, 220);
  tone(196, 0.6, 'sawtooth', 0.03, 0, 130);
}

export function playTackle() {
  noiseBurst(0.16, 0.2, 500, 0, 180);
}

const MENU_NOTES = [262, 330, 392, 523, 392, 330, 294, 392];
let musicStep = 0;

export function startMenuMusic() {
  if (musicTimer !== null || muted) return;
  musicTimer = window.setInterval(() => {
    if (muted) return;
    const note = MENU_NOTES[musicStep % MENU_NOTES.length];
    tone(note, 0.34, 'triangle', 0.045);
    if (musicStep % 4 === 0) tone(note / 2, 0.5, 'sine', 0.05);
    musicStep += 1;
  }, 300);
}

export function stopMenuMusic() {
  if (musicTimer !== null) {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
}

export function toggleMute() {
  muted = !muted;
  if (ctx) {
    if (crowdGain) crowdGain.gain.value = muted ? 0 : 0.05;
    if (muted) stopMenuMusic();
  }
  return muted;
}

export function isMuted() {
  return muted;
}
