// Tumbleworks — dossier builder (make.fun entry).
// Copies game/ + screenshots/ into the output dir, then writes dossier.json
// with the kit's buildDossier. Deterministic: entries are copied in sorted
// order as raw bytes, so two runs from the same tree are byte-identical.
//
// Usage:  MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)));
const outDir = process.env.MAKEFUN_OUTPUT_DIR
  ? resolve(process.env.MAKEFUN_OUTPUT_DIR)
  : '/output';

function copyTreeSorted(srcDir: string, dstDir: string): number {
  let count = 0;
  mkdirSync(dstDir, { recursive: true });
  const entries = readdirSync(srcDir).sort();
  for (const name of entries) {
    const src = join(srcDir, name);
    const dst = join(dstDir, name);
    const st = statSync(src);
    if (st.isDirectory()) {
      count += copyTreeSorted(src, dst);
    } else if (st.isFile()) {
      // Raw byte copy — no transforms, so the output is reproducible.
      writeFileSync(dst, readFileSync(src));
      count++;
    }
  }
  return count;
}

function main(): void {
  mkdirSync(outDir, { recursive: true });
  const gameSrc = join(repoRoot, 'game');
  const shotsSrc = join(repoRoot, 'screenshots');
  if (!existsSync(gameSrc)) throw new Error(`missing game/ dir at ${gameSrc}`);
  if (!existsSync(shotsSrc)) throw new Error(`missing screenshots/ dir at ${shotsSrc}`);

  const gameOut = join(outDir, 'game');
  const shotsOut = join(outDir, 'screenshots');
  rmSync(gameOut, { recursive: true, force: true });
  rmSync(shotsOut, { recursive: true, force: true });
  const gameFiles = copyTreeSorted(gameSrc, gameOut);
  const shotFiles = copyTreeSorted(shotsSrc, shotsOut);

  const dossier = buildDossier(outDir, {
    text_max_bytes: 400000,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 48 * 1024 * 1024,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  // Report cap headroom, not just the total: the 400k text cap counts the
  // dossier's text field, while the file total also includes the JPEGs.
  const parsed = JSON.parse(new TextDecoder().decode(dossier)) as { text?: string };
  const textBytes = new TextEncoder().encode(parsed.text ?? '').length;
  const shotNames = readdirSync(shotsOut).sort().join(',');
  console.log(
    `Tumbleworks dossier: ${dossier.length} bytes total, text ${textBytes}/400000 bytes, ${gameFiles} game files, ${shotFiles} screenshots [${shotNames}] -> ${join(outDir, 'dossier.json')}`,
  );
}

main();
