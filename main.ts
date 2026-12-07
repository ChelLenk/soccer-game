// Striker Five — the hand-in program (Node 22, standard library only). The game is
// this directory's game/ folder: plain static files a desktop browser loads offline
// (game/index.html and its ES modules, no library, no network request). This program
// copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored make.fun
// library. Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve it locally with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes; the rest
// refuse an entry the scorer would refuse (more than 4 screenshots or one over
// 256 KiB; more than 993 files in game/ or 48 MiB of game files in all, or a path
// under game/ over 1000 bytes; game/ counts beside /output's own 1000-entry cap).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const line of listProblems(out)) console.error(`  ${line}`);
  process.exitCode = 1;
}

// A short, independent pass over the copied tree, naming every problem buildDossier
// could have refused on, so a local run shows all of them at once instead of one.
function listProblems(dir: string): string[] {
  const problems: string[] = [];
  const walk = (rel: string): { files: number; bytes: number } => {
    const path = join(dir, rel);
    let files = 0;
    let bytes = 0;
    let entries: ReturnType<typeof readdirSync>;
    try {
      entries = readdirSync(path, { withFileTypes: true });
    } catch {
      problems.push(`${rel} cannot be read`);
      return { files, bytes };
    }
    for (const e of entries) {
      const child = rel === '' ? e.name : `${rel}/${e.name}`;
      const stat = lstatSync(join(dir, child));
      if (!stat.isFile() && !stat.isDirectory()) {
        problems.push(`${child} is not a plain file or directory`);
        continue;
      }
      if (stat.isDirectory()) {
        const sub = walk(child);
        files += sub.files;
        bytes += sub.bytes;
      } else {
        files += 1;
        bytes += stat.size;
        if (Buffer.byteLength(child) > 1000) problems.push(`${child} has a path over 1000 bytes`);
      }
    }
    return { files, bytes };
  };
  const game = walk('game');
  if (game.files > 993) problems.push(`game/ has ${game.files} files (max 993)`);
  if (game.bytes > 50331648) problems.push(`game/ is ${game.bytes} bytes (max 50331648)`);
  if (!existsSync(join(dir, 'game', 'index.html'))) problems.push('game/index.html is missing');
  const shots = existsSync(join(dir, 'screenshots')) ? readdirSync(join(dir, 'screenshots')).filter((n) => !n.startsWith('.')) : [];
  if (shots.length > 4) problems.push(`screenshots/ has ${shots.length} files (max 4)`);
  for (const name of shots) {
    const size = lstatSync(join(dir, 'screenshots', name)).size;
    if (size > 262144) problems.push(`screenshots/${name} is ${size} bytes (max 262144)`);
  }
  return problems;
}
