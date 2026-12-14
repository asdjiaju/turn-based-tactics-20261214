// Ember Banner — entrypoint for the make.fun turn-based tactics bounty.
//
// The playable game is the offline static site in game/ (open
// game/index.html in a desktop browser). When the grader runs this file
// with Node 22, it stages game/ plus screenshots/ into the output folder
// and asks the vendored make.fun library to summarise them as
// dossier.json, which is what the judge reads.
//
// Local run:  MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Limits the scorer enforces: four screenshots at 256 KiB apiece, a
// bounded game/ tree, and 160 KiB of source text inside the dossier.
const limits = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function stage(name: string): void {
  cpSync(join(root, name), join(outputDir, name), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
stage('game');
stage('screenshots');

try {
  const dossier = buildDossier(outputDir, limits);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`Ember Banner dossier ready (${dossier.length} bytes)`);
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`Ember Banner dossier refused: ${error.message}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
