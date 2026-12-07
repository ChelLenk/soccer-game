# Striker Five — 5-a-side soccer

![make.fun bounty](https://make.fun/badge/best-soccer-game-20261207-1600.svg)
[![make.fun rank](https://make.fun/badge/best-soccer-game-20261207-1600/ChelLenk/soccer-game/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![make.fun reward](https://make.fun/badge/best-soccer-game-20261207-1600/ChelLenk/soccer-game/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

A complete 5-a-side soccer game, built for the make.fun bounty
**[Make the best soccer game](https://make.fun/c/best-soccer-game-20261207-1600)**.

Two minutes, five players a side, one winner. Pick your club from four
original fictional teams — Harbor City, Ember Town, Golden Vale and Mistral
Coast — pick a difficulty, and play a full match: kick-off countdown, live
scoreboard and clock, throw-ins, corners and goal kicks, goal celebrations
with confetti and a roaring crowd, and a full-time screen with the match stats.

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and open
http://localhost:8080). No network, no build step — every file the game needs
is under `game/`, and every sound is synthesised live with WebAudio.

| Input | Action |
| --- | --- |
| WASD / arrow keys | Move the active player (ringed in white) |
| Shift | Sprint (drains stamina, shown bottom-left) |
| Space or J | Shoot — aim with the mouse, toward the far corner |
| K or X | Pass to the best open teammate |
| Click the pitch | Pass toward the cursor |
| L or C | Slide tackle (wins the ball, costs stamina) |
| Q or Tab | Switch to another teammate |
| P or Esc | Pause · R | Restart at full time · M | Mute |

The game switches you to the teammate nearest the ball when you defend, and
to the carrier when you have it. Your AI teammates spread into support spots,
your defenders chase and mark, and the goalkeeper tracks the ball and dives at
shots. The away side does the same, tuned by difficulty: Amateur, Pro or
Legend.

## What is in the match

- **Real match flow** — kick-off, 2:00 clock, goals, celebrations, restarts
  (throw-in, corner, goal kick), and a full-time whistle with a stats table:
  goals, shots, shots on target, pass completion, tackles, possession.
- **Ball physics** — rolling friction, lifted shots that can clear the bar,
  loose-ball scrambles, slide tackles that pop the ball free.
- **AI** — carriers dribble, pass under pressure and shoot in range;
  defenders press, mark and tackle; goalkeepers hold the line and dive.
- **Feel** — striped mowed pitch, goal nets, shadows, ball spin and trail,
  goal confetti, crowd murmur that swells after a goal, whistle, kick thump
  and a quiet menu tune — all synthesised, no audio files.
- **Screenshots** — `screenshots/` holds four real renders of the game:
  the title menu, open play, a goal celebration and full time. They are
  staged deterministically with `?shot=start|play|goal|end&seed=7` (see
  `shots.json`).

## Files

- `game/index.html` — the page; `game/src/` — the game, one job per file:
  `config.js` (pitch, clubs, difficulties), `world.js` (match state and
  rules), `physics.js` (ball and pitch rules), `ai.js` (team brains),
  `render.js` (pitch, players, HUD, menus), `audio.js` (synth sounds),
  `input.js` (keyboard and mouse), `shots.js` (screenshot scenes),
  `main.js` (boot and game loop).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json` with the vendored make.fun
  library (`vendor/makefun-game.ts`). Run it with
  `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
- `serve.ts` — a tiny local static server for development.
- `LICENSE` — MIT.

## License

MIT — see `LICENSE`.
