import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

import { Snapshot } from "./vendor/makefun-board.js";
import { rankAll, buildDetail, FarmPlan } from "./lib/model.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || join(__dirname, "input");
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || join(__dirname, "dashboard");

interface Dossier {
  watchlist: string[];
  board: BoardRow[];
  detail: Record<string, DetailView>;
  screenshots: string[];
}

interface BoardRow {
  slug: string;
  name: string;
  category: string;
  tvl: number;
  change_7d: number;
  implied_value_usd: number;
  implied_value_low: number;
  implied_value_high: number;
  peer_odds_pct: number;
  farm_ev_per_hour: number;
  rank: number;
  rank_low: number;
  rank_high: number;
  has_token: boolean;
}

interface DetailView {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number;
  age_days: number;
  implied_value_usd: number;
  implied_value_low: number;
  implied_value_high: number;
  peer_odds_pct: number;
  peer_odds_low: number;
  peer_odds_high: number;
  farm_ev_per_hour: number;
  farm_plan: FarmPlan;
  value_components: ValueComponents;
  evidence: EvidenceItem[];
}

interface ValueComponents {
  size_curve: number;
  growth: number;
  maturity: number;
  category_base: number;
  chain_diversity: number;
  peer_anchor: number;
}

interface EvidenceItem {
  label: string;
  value: string;
  source: string;
}

function loadSnapshot(): Snapshot {
  const raw = readFileSync(join(INPUT_DIR, "snapshot.json"), "utf-8");
  return JSON.parse(raw);
}

function loadWatchlist(snap: Snapshot): string[] {
  return snap.watchlist || [];
}

function saveDossier(d: Dossier) {
  writeFileSync(join(OUTPUT_DIR, "dossier.json"), JSON.stringify(d, null, 2));
}

function main() {
  const snap = loadSnapshot();
  const watchlist = loadWatchlist(snap);

  const { board, detail } = rankAll(snap, watchlist);

  const dossier: Dossier = {
    watchlist,
    board,
    detail,
    screenshots: ["screenshots/1-board.png", "screenshots/2-detail.png", "screenshots/3-filtered.png"]
  };

  if (!existsSync(OUTPUT_DIR)) mkdirSync(OUTPUT_DIR, { recursive: true });
  saveDossier(dossier);

  console.log(`Built dossier: ${board.length} board rows, ${Object.keys(detail).length} detail views`);
}

main();