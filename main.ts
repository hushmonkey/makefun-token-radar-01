import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "fs";
import { join } from "path";
import { fileURLToPath } from "url";
import { rankAll, BoardRow } from "./lib/model.js";
import { buildDossier } from "./vendor/makefun-board.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = join(__filename, "..");

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || join(__dirname, "input");
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || join(__dirname, "output");

function loadSnapshot() {
  const raw = readFileSync(join(INPUT_DIR, "snapshot.json"), "utf-8");
  return JSON.parse(raw);
}

function loadWatchlist(snap) {
  return snap.watchlist || [];
}

function convertToGateBoardRow(row: BoardRow) {
  return {
    slug: row.slug,
    name: row.name,
    category: row.category,
    tvl: row.tvl,
    change_7d: row.change_7d,
    implied_value_usd: row.implied_value_usd,
    implied_value_low: row.implied_value_low,
    implied_value_high: row.implied_value_high,
    peer_odds_pct: row.peer_odds_pct,
    farm_ev_per_hour: row.farm_ev_per_hour,
    rank: row.rank,
    rank_low: row.rank_low,
    rank_high: row.rank_high,
    has_token: false,
    farm_steps: row.farm_steps || [
      `Use a fresh wallet for ${row.name} farming activities. Cost: under $3 of gas. Time: 5 minutes.`,
      `Supply liquidity to ${row.name} core pools. Cost: $5000 capital + $8 gas. Time: 15 minutes to set up.`,
      `Make qualifying actions weekly (deposit, borrow, swap, vote). Cost: ~$2 gas/week. Time: 10 minutes/week.`,
      `Hold position for 30+ days for snapshot eligibility. Cost: capital stays in position. Time: 30+ days.`,
      `Check ${row.name}'s official rewards page for claim links. Cost: free. Time: 10 minutes.`,
      `Log wallet, dates, and transactions for repeatability. Cost: nothing. Time: 5 minutes.`
    ]
  };
}

async function main() {
  const snap = loadSnapshot();
  const watchlist = loadWatchlist(snap);

  const { board, detail } = rankAll(snap, watchlist);

  // Convert to gate-expected format
  const gateRows = board.map(convertToGateBoardRow);

  // Ensure output directory exists
  if (!existsSync(OUTPUT_DIR)) mkdirSync(OUTPUT_DIR, { recursive: true });

  // Write board.json with rows array
  writeFileSync(join(OUTPUT_DIR, "board.json"), JSON.stringify({ rows: gateRows }, null, 2) + "\n");

  // Write data.js for dashboard
  const radarData = {
    as_of: snap.as_of,
    source: snap.source,
    floor_usd: snap.floor_usd,
    watchlist_size: snap.watchlist.length,
    board_size: gateRows.length,
    rows: gateRows.map(r => ({
      rank: r.rank,
      slug: r.slug,
      name: r.name,
      category: r.category,
      chains: r.chains || [],
      tvl_usd: r.tvl,
      change_7d: r.change_7d,
      implied_value_usd: r.implied_value_usd,
      growth_multiplier: 1.0,
      maturity_multiplier: 1.0
    })),
    live: snap.protocols
      .filter(p => p.mcap_usd !== null && p.gecko_id !== null && p.category !== "CEX")
      .sort((a, b) => (b.mcap_usd || 0) - (a.mcap_usd || 0))
      .slice(0, 24)
      .map(p => ({
        slug: p.slug,
        name: p.name,
        category: p.category,
        chains: p.chains,
        tvl_usd: p.tvl_usd,
        mcap_usd: p.mcap_usd,
        change_7d: p.change_7d
      }))
  };
  writeFileSync(join(OUTPUT_DIR, "data.js"), `window.RADAR=${JSON.stringify(radarData)};\n`);

  // Copy dashboard/
  function copyFiles(from: string, to: string): string[] {
    if (!existsSync(from)) return [];
    mkdirSync(to, { recursive: true });
    const copied: string[] = [];
    for (const name of readdirSync(from)) {
      if (name.startsWith(".")) continue;
      const path = join(from, name);
      if (!statSync(path).isFile()) continue;
      copyFileSync(path, join(to, name));
      copied.push(name);
    }
    return copied;
  }

  copyFiles(join(__dirname, "dashboard"), join(OUTPUT_DIR, "dashboard"));
  const shots = copyFiles(join(__dirname, "screenshots"), join(OUTPUT_DIR, "screenshots"));

  // Write dossier.json
  writeFileSync(
    join(OUTPUT_DIR, "dossier.json"),
    buildDossier(OUTPUT_DIR, {
      text_max_bytes: 65536,
      screenshots: { max: 4, max_bytes: 524288 },
      dashboard: { max_files: 400, max_bytes: 4194304 }
    })
  );

  console.log(`Built dossier: ${gateRows.length} board rows, ${Object.keys(detail).length} detail views`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});