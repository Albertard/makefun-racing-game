// Senja Sprint entry program (Node 22, standard library only).
//
// Hands the game in: copies game/ and screenshots/ from this
// repository into the output directory and writes dossier.json there
// with buildDossier from vendor/makefun-game.ts.
//
//   MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
//
// Outside the grader MAKEFUN_OUTPUT_DIR stands in for /output. The
// output directory itself is never removed: on the grader it is a
// mount point that cannot be deleted, so only its contents are
// cleared and rebuilt. Every file is written 0644, every directory
// 0755, so the result is byte-stable across runs.

import { buildDossier } from './vendor/makefun-game.ts';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

function clearContents(dir) {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true, mode: 0o755 });
    return;
  }
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
  chmodSync(dir, 0o755);
}

function copyTree(source, target) {
  mkdirSync(target, { recursive: true });
  chmodSync(target, 0o755);
  for (const entry of readdirSync(source)) {
    const from = join(source, entry);
    const to = join(target, entry);
    const stat = statSync(from);
    if (stat.isDirectory()) {
      copyTree(from, to);
    } else if (stat.isFile()) {
      copyFileSync(from, to);
      chmodSync(to, 0o644);
    } else {
      throw new Error(`refusing to copy non-regular entry: ${from}`);
    }
  }
}

function countEntries(dir) {
  let total = 0;
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    total += 1;
    if (statSync(path).isDirectory()) total += countEntries(path);
  }
  return total;
}

clearContents(OUTPUT_DIR);
copyTree(join(REPO_ROOT, 'game'), join(OUTPUT_DIR, 'game'));
copyTree(join(REPO_ROOT, 'screenshots'), join(OUTPUT_DIR, 'screenshots'));

const dossier = buildDossier(OUTPUT_DIR, CAPS);
writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);
chmodSync(join(OUTPUT_DIR, 'dossier.json'), 0o644);

const gameEntries = countEntries(join(OUTPUT_DIR, 'game'));
const shotEntries = countEntries(join(OUTPUT_DIR, 'screenshots'));
console.log(`Senja Sprint entry written to ${OUTPUT_DIR}`);
console.log(`game/ entries: ${gameEntries}, screenshots/ entries: ${shotEntries}`);
console.log(`dossier.json bytes: ${Buffer.byteLength(dossier, 'utf8')}`);
