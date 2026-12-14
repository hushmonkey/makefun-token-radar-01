// Token Radar entrypoint (Node 22, standard library only).
// Reads /input/snapshot.json (or --input), scores pre-token protocols via lib/model.ts,
// writes /output/board.json and /output/data.js, copies dashboard/ and screenshots/,
// and builds /output/dossier.json via vendor/makefun-board.ts.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function getArg(name: string, fallback: string): string {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && idx + 1 < process.argv.length) return process.argv[idx + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

function copyDirFiles(src: string, dst: string): string[] {
  if (!existsSync(src)) return [];
  mkdirSync(dst, { recursive: true });
  const names: string[] = [];
  for (const name of readdirSync(src).sort()) {
    if (name.startsWith('.')) continue;
    const full = join(src, name);
    if (!statSync(full).isFile()) continue;
    copyFileSync(full, join(dst, name));
    names.push(name);
  }
  return names;
}

const inArg = getArg('input', '/input');
const inFile = inArg.endsWith('.json') ? inArg : join(inArg, 'snapshot.json');
if (!existsSync(inFile)) {
  process.stderr.write(`token-radar: missing snapshot at ${inFile}\n`);
  process.exit(2);
}

const outDir = getArg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const snapshot = parseSnapshot(readFileSync(inFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
if (radar.ranked_count + radar.live_count + radar.aside_count !== radar.total_protocols) {
  process.stderr.write(`token-radar: accounting mismatch ${radar.ranked_count}+${radar.live_count}+${radar.aside_count}!=${radar.total_protocols}\n`);
  process.exit(1);
}
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token-radar: board rejected: ${issue}\n`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outDir, 'data.js'), dataScript(radar));

const dashFiles = copyDirFiles(join(here, 'dashboard'), join(outDir, 'dashboard'));
const shotFiles = copyDirFiles(join(here, 'screenshots'), join(outDir, 'screenshots'));

if (shotFiles.length < 3) {
  process.stderr.write(`token-radar: screenshots/ needs 3-4 images, found ${shotFiles.length}\n`);
  process.exit(1);
}
for (const name of shotFiles) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token-radar: invalid screenshot filename ${name}\n`);
    process.exit(1);
  }
}

const dossier = buildDossier(outDir, {
  text_max_bytes: TEXT_MAX_BYTES,
  screenshots: SCREENSHOT_CAPS,
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

process.stdout.write(
  `token-radar: ${radar.total_protocols} protocols -> ${radar.ranked_count} ranked (${radar.watchlist_count} watchlist, ${radar.off_list_count} off-list, ${radar.early_count} early), ` +
    `${radar.live_count} live, ${radar.aside_count} set aside | checksum ${radar.board_checksum}\n` +
    `token-radar: wrote ${dashFiles.length} dashboard files and ${shotFiles.length} screenshots to ${outDir}\n`,
);
