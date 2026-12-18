// Emberfall Duel — make.fun packaging entry.
// Copies the static game and its screenshots into the output directory and
// asks the vendored kit helper to build (and validate) dossier.json.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): string {
  const src = join(here, name);
  const dst = join(outDir, name);
  if (!existsSync(src)) throw new Error(`missing required directory: ${name}`);
  cpSync(src, dst, { recursive: true });
  return dst;
}

async function main(): Promise<void> {
  mkdirSync(outDir, { recursive: true });
  copyTree('game');
  copyTree('screenshots');

  // The kit helper reads game/ + screenshots/ under the given directory,
  // validates them against the caps, and returns the dossier bytes.
  const dossier = await buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`Emberfall Duel packaged into ${outDir}`);
}

main().catch((err: unknown) => {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exit(1);
  }
  console.error(err instanceof Error ? err.stack || err.message : String(err));
  process.exit(1);
});
