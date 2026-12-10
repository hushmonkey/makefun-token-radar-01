import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || join(__dirname, "input");
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || join(__dirname, "dashboard");

async function loadModel() {
  const modelUrl = new URL("./lib/model.js", import.meta.url);
  const { rankAll } = await import(modelUrl.href);
  return { rankAll };
}

function loadSnapshot() {
  const raw = readFileSync(join(INPUT_DIR, "snapshot.json"), "utf-8");
  return JSON.parse(raw);
}

function loadWatchlist(snap) {
  return snap.watchlist || [];
}

function saveDossier(d) {
  writeFileSync(join(OUTPUT_DIR, "dossier.json"), JSON.stringify(d, null, 2));
}

async function main() {
  const { rankAll } = await loadModel();
  const snap = loadSnapshot();
  const watchlist = loadWatchlist(snap);

  const { board, detail } = rankAll(snap, watchlist);

  const dossier = {
    watchlist,
    board,
    detail,
    screenshots: ["screenshots/1-board.png", "screenshots/2-detail.png", "screenshots/3-filtered.png"]
  };

  if (!existsSync(OUTPUT_DIR)) mkdirSync(OUTPUT_DIR, { recursive: true });
  saveDossier(dossier);

  console.log(`Built dossier: ${board.length} board rows, ${Object.keys(detail).length} detail views`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});