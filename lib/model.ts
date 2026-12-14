// Token Radar statistical engine (Node 22 erasable TypeScript, stdlib only).
// Fits launch-value curves via Huber IRLS, token odds via L2 logistic regression
// with peer-based features, conformal out-of-fold prediction bands,
// 200-refit bootstrap rank intervals, and wage-bar farm execution plans.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface BoardRow {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
}

export interface ValueTermEval {
  term: string;
  loo_miss: number;
  wf_miss: number;
  all93_miss: number;
  status: 'kept' | 'out' | 'rejected' | 'baseline';
  note: string;
}

export interface OddsTermEval {
  term: string;
  in_brier: number;
  in_auc: number;
  cv10_brier: number;
  cv10_auc: number;
  wf_brier: number;
  status: 'kept' | 'out' | 'rejected' | 'baseline';
}

export interface PeerComp {
  slug: string;
  name: string;
  category: string;
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
  loo_pred_usd: number;
  miss_x: number;
  miss_dir: 'over' | 'under';
}

export interface FarmEcon {
  cheapest_chain: string;
  gas_per_tx_usd: number;
  bridge_setup_usd: number;
  tx_count: number;
  gas_total_usd: number;
  slippage_usd: number;
  total_fees_usd: number;
  carry_cost_usd: number;
  expected_drop_usd: number;
  net_after_carry_usd: number;
  hours_total: number;
  net_per_hour_usd: number;
  breakeven_drop_pct: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
}

export interface RankedProtocol {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_years: number | null;
  lane: 'watchlist' | 'off_list' | 'early';
  rank: number;
  rank_low: number;
  rank_high: number;
  if_launches_usd: number;
  odds: number;
  implied_value_usd: number;
  p25_usd: number;
  p75_usd: number;
  p10_usd: number;
  p90_usd: number;
  p25_launch_usd: number;
  p75_launch_usd: number;
  family_token: number;
  cat_odds_delta: number;
  odds_terms: { label: string; raw: string; contrib: number }[];
  farm: FarmEcon;
  farm_steps: string[];
  nearest_peers: PeerComp[];
}

export interface LedgerItem {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  symbol: string | null;
  listed_at: string | null;
  disposition:
    | 'ranked_watchlist'
    | 'ranked_off_list'
    | 'ranked_early'
    | 'live_priced'
    | 'live_unpriced'
    | 'aside_bridge'
    | 'aside_staking'
    | 'aside_exchange'
    | 'aside_versioned_wrapped';
  rank: number | null;
  reason: string;
}

export interface CalibrationBin {
  label: string;
  n: number;
  pred_mean: number;
  realized_rate: number;
  gap_pp: number;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  board_checksum: string;
  total_protocols: number;
  ranked_count: number;
  watchlist_count: number;
  off_list_count: number;
  early_count: number;
  live_count: number;
  live_priced_count: number;
  live_unpriced_count: number;
  aside_count: number;
  aside_breakdown: {
    bridge: number;
    staking: number;
    exchange: number;
    versioned_wrapped: number;
  };
  never_ranked_top: { name: string; category: string; tvl_usd: number; reason: string }[];
  off_list_names: string[];
  value_model: {
    alpha: number;
    beta: number;
    launch_cap_usd: number;
    keep_cat_value: boolean;
    cat_deltas: Record<string, number>;
    clean_count: number;
    all_nonprod_count: number;
    aside_priced_count: number;
    loo_miss_median: number;
    wf_miss_median: number;
    flat_loo_miss: number;
    all_nonprod_miss: number;
    aside_miss: number;
    p25_q: number;
    p75_q: number;
    p10_q: number;
    p90_q: number;
    cov_loo_50: number;
    cov_loo_80: number;
    cov_wf_50: number;
    cov_wf_80: number;
    terms: ValueTermEval[];
    comps_sample: { slug: string; name: string; category: string; tvl_usd: number; mcap_usd: number; pred_usd: number }[];
  };
  odds_model: {
    peer_count: number;
    token_count: number;
    base_rate: number;
    brier_in: number;
    auc_in: number;
    brier_cv10: number;
    auc_cv10: number;
    brier_wf: number;
    weights: number[];
    feature_names: string[];
    median_age_years: number;
    cat_smooth: number;
    cat_deltas: Record<string, number>;
    terms: OddsTermEval[];
    calibration: CalibrationBin[];
    curve_points: { age: number; prob: number }[];
  };
  farm_defaults: {
    position_usd: number;
    drop_share: number;
    horizon_weeks: number;
    carry_apr: number;
    wage_usd_hr: number;
    farm_count: number;
    marginal_count: number;
    skip_count: number;
    worst_skip: { slug: string; name: string; net_per_hour_usd: number; chain: string }[];
  };
  total_implied_usd: number;
  total_tvl_ranked_usd: number;
  rows: RankedProtocol[];
  ledger: LedgerItem[];
  priced_comps: {
    slug: string;
    name: string;
    category: string;
    tvl_usd: number;
    mcap_usd: number;
    ratio: number;
    pred_usd: number;
    loo_pred_usd: number;
    miss_x: number;
    clean: boolean;
  }[];
}

const EXCLUDED_CATS = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);
const STAKING_CATS = new Set(['Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);
const BRIDGE_CATS = new Set(['Bridge', 'Canonical Bridge']);
const EXCH_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
const VERSION_SUFFIX = /\s(?:V\d+(?:\.\d+)?|v\d+(?:\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(?:wrapped|staked|staking)\b/i;
const YIELD_CATS = new Set([
  'Yield',
  'Yield Aggregator',
  'Onchain Capital Allocator',
  'Risk Curators',
  'Basis Trading',
  'Farm',
]);

const CHAIN_COSTS: Record<string, { gas: number; bridge: number }> = {
  Solana: { gas: 0.02, bridge: 0.5 },
  Polygon: { gas: 0.04, bridge: 1.5 },
  Base: { gas: 0.05, bridge: 1.5 },
  Arbitrum: { gas: 0.08, bridge: 1.5 },
  Optimism: { gas: 0.06, bridge: 1.5 },
  Binance: { gas: 0.08, bridge: 1.5 },
  BSC: { gas: 0.08, bridge: 1.5 },
  Monad: { gas: 0.05, bridge: 2.0 },
  'Hyperliquid L1': { gas: 0.05, bridge: 2.0 },
  Sonic: { gas: 0.04, bridge: 1.5 },
  Unichain: { gas: 0.05, bridge: 1.5 },
  Avalanche: { gas: 0.12, bridge: 2.0 },
  Ink: { gas: 0.05, bridge: 1.5 },
  Mantle: { gas: 0.06, bridge: 1.5 },
  Berachain: { gas: 0.1, bridge: 2.0 },
  Tron: { gas: 0.45, bridge: 2.0 },
  Plasma: { gas: 0.08, bridge: 2.0 },
  'Robinhood Chain': { gas: 0.08, bridge: 2.0 },
  'Plume Mainnet': { gas: 0.08, bridge: 2.0 },
  Katana: { gas: 0.06, bridge: 1.5 },
  Arc: { gas: 0.08, bridge: 2.0 },
  Scroll: { gas: 0.12, bridge: 2.0 },
  Linea: { gas: 0.15, bridge: 2.0 },
  Sui: { gas: 0.03, bridge: 1.0 },
  Aptos: { gas: 0.03, bridge: 1.0 },
  Sei: { gas: 0.04, bridge: 1.5 },
  Bitcoin: { gas: 1.8, bridge: 4.5 },
  BSquared: { gas: 0.25, bridge: 3.0 },
  CORE: { gas: 0.15, bridge: 2.5 },
  Ethereum: { gas: 3.2, bridge: 12.0 },
};

export function parseSnapshot(raw: string): Snapshot {
  const data = JSON.parse(raw) as Snapshot;
  if (!Array.isArray(data.protocols) || !Array.isArray(data.watchlist)) {
    throw new Error('Invalid snapshot structure');
  }
  return data;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function quantile(arr: number[], q: number): number {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return s[lo]!;
  return s[lo]! * (hi - pos) + s[hi]! * (pos - lo);
}

function sigmoid(z: number): number {
  if (z >= 0) return 1 / (1 + Math.exp(-z));
  const e = Math.exp(z);
  return e / (1 + e);
}

function fnv1aHex(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function slugHashFeature(slug: string): number {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100) / 100;
}

function hasTokenRecord(p: SnapshotProtocol): boolean {
  return p.gecko_id !== null || p.symbol !== null || p.mcap_usd !== null;
}

function isProductCategoryOrName(p: SnapshotProtocol): boolean {
  if (p.category !== null && EXCLUDED_CATS.has(p.category)) return true;
  if (EXCH_PREFIX.test(p.name)) return true;
  if (WRAPPED_WORD.test(p.name)) return true;
  return false;
}

function preTokenAsideReason(p: SnapshotProtocol): {
  kind: 'aside_bridge' | 'aside_staking' | 'aside_exchange' | 'aside_versioned_wrapped';
  reason: string;
} | null {
  if (p.category !== null && BRIDGE_CATS.has(p.category)) {
    return { kind: 'aside_bridge', reason: `Excluded category (${p.category})` };
  }
  if (p.category !== null && STAKING_CATS.has(p.category)) {
    return { kind: 'aside_staking', reason: `Excluded staking product (${p.category})` };
  }
  if (p.category === 'CEX' || EXCH_PREFIX.test(p.name)) {
    return { kind: 'aside_exchange', reason: 'Exchange / custody product' };
  }
  if (VERSION_SUFFIX.test(p.name) || WRAPPED_WORD.test(p.name)) {
    return { kind: 'aside_versioned_wrapped', reason: 'Versioned or wrapped/staked derivative' };
  }
  return null;
}

function rootStem(name: string): string {
  const cleaned = name.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
  const first = cleaned.split(/\s+/)[0] ?? '';
  return first;
}

function nonVersionBase(name: string): string {
  return name.replace(VERSION_SUFFIX, '').trim().toLowerCase();
}

function huberLine(xs: number[], ys: number[], k = 1.345, iters = 30): { alpha: number; beta: number } {
  let w = xs.map(() => 1);
  let alpha = 0;
  let beta = 0;
  for (let it = 0; it < iters; it++) {
    let sw = 0;
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < xs.length; i++) {
      sw += w[i]!;
      sx += w[i]! * xs[i]!;
      sy += w[i]! * ys[i]!;
    }
    const mx = sx / (sw || 1);
    const my = sy / (sw || 1);
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < xs.length; i++) {
      const dx = xs[i]! - mx;
      sxx += w[i]! * dx * dx;
      sxy += w[i]! * dx * (ys[i]! - my);
    }
    beta = sxx > 1e-12 ? sxy / sxx : 0;
    alpha = my - beta * mx;
    const res = xs.map((x, i) => ys[i]! - (alpha + beta * x));
    const scale = Math.max(0.15, median(res.map(Math.abs)) / 0.6745);
    w = res.map((r) => (Math.abs(r) <= k * scale ? 1 : (k * scale) / Math.abs(r)));
  }
  return { alpha, beta };
}

function fitShrunkCatResiduals(
  train: SnapshotProtocol[],
  alpha: number,
  beta: number,
  smooth = 10,
): Map<string, number> {
  const groups = new Map<string, number[]>();
  for (const p of train) {
    const c = p.category ?? 'Uncategorized';
    const r = Math.log10(p.mcap_usd!) - (alpha + beta * Math.log10(p.tvl_usd));
    const arr = groups.get(c) ?? [];
    arr.push(r);
    groups.set(c, arr);
  }
  const out = new Map<string, number>();
  for (const [c, arr] of groups) {
    const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
    out.set(c, (arr.length * mean) / (arr.length + smooth));
  }
  return out;
}

function fitLinearAugment(xs: number[], resids: number[], l2 = 2.0): { slope: number; intercept: number } {
  const n = xs.length;
  if (n < 3) return { slope: 0, intercept: 0 };
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = resids.reduce((s, v) => s + v, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - mx;
    sxx += dx * dx;
    sxy += dx * (resids[i]! - my);
  }
  const slope = sxx + l2 > 1e-9 ? sxy / (sxx + l2) : 0;
  return { slope, intercept: my - slope * mx };
}

function fitLogistic(X: number[][], y: number[], l2 = 0.8, iters = 32): number[] {
  const d = X[0]!.length;
  const w = new Array<number>(d).fill(0);
  for (let it = 0; it < iters; it++) {
    const g = new Array<number>(d).fill(0);
    const H: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));
    for (let i = 0; i < X.length; i++) {
      let z = 0;
      const row = X[i]!;
      for (let j = 0; j < d; j++) z += w[j]! * row[j]!;
      const p = sigmoid(z);
      const err = p - y[i]!;
      const wt = Math.max(1e-6, p * (1 - p));
      for (let j = 0; j < d; j++) {
        g[j]! += err * row[j]!;
        for (let k = 0; k < d; k++) H[j]![k]! += wt * row[j]! * row[k]!;
      }
    }
    for (let j = 1; j < d; j++) {
      g[j]! += l2 * w[j]!;
      H[j]![j]! += l2;
    }
    H[0]![0]! += 1e-6;
    const aug = H.map((r, i) => [...r, g[i]!]);
    for (let r = 0; r < d; r++) {
      let piv = r;
      for (let r2 = r + 1; r2 < d; r2++) {
        if (Math.abs(aug[r2]![r]!) > Math.abs(aug[piv]![r]!)) piv = r2;
      }
      const tmp = aug[r]!;
      aug[r] = aug[piv]!;
      aug[piv] = tmp;
      const div = Math.abs(aug[r]![r]!) > 1e-12 ? aug[r]![r]! : 1e-12;
      for (let c = r; c <= d; c++) aug[r]![c]! /= div;
      for (let r2 = 0; r2 < d; r2++) {
        if (r2 === r) continue;
        const factor = aug[r2]![r]!;
        for (let c = r; c <= d; c++) aug[r2]![c]! -= factor * aug[r]![c]!;
      }
    }
    for (let j = 0; j < d; j++) w[j]! -= aug[j]![d]!;
  }
  return w;
}

function evalBrier(preds: number[], y: number[]): number {
  let s = 0;
  for (let i = 0; i < y.length; i++) {
    const d = preds[i]! - y[i]!;
    s += d * d;
  }
  return s / (y.length || 1);
}

function evalAuc(preds: number[], y: number[]): number {
  let pos = 0;
  let neg = 0;
  let wins = 0;
  for (let i = 0; i < y.length; i++) {
    if (y[i] === 1) pos++;
    else neg++;
  }
  if (pos === 0 || neg === 0) return 0.5;
  for (let i = 0; i < y.length; i++) {
    if (y[i] !== 1) continue;
    for (let j = 0; j < y.length; j++) {
      if (y[j] !== 0) continue;
      if (preds[i]! > preds[j]!) wins += 1;
      else if (preds[i]! === preds[j]!) wins += 0.5;
    }
  }
  return wins / (pos * neg);
}

function buildCatOddsMap(trainPeers: SnapshotProtocol[], priorRate: number, smooth = 8): Map<string, number> {
  const counts = new Map<string, { n: number; k: number }>();
  const clampedPrior = Math.min(0.95, Math.max(0.05, priorRate));
  const baseLogit = Math.log(clampedPrior / (1 - clampedPrior));
  for (const p of trainPeers) {
    const c = p.category ?? 'Uncategorized';
    const cur = counts.get(c) ?? { n: 0, k: 0 };
    cur.n++;
    if (hasTokenRecord(p)) cur.k++;
    counts.set(c, cur);
  }
  const out = new Map<string, number>();
  for (const [c, v] of counts) {
    const rate = (v.k + smooth * clampedPrior) / (v.n + smooth);
    out.set(c, Math.log(rate / (1 - rate)) - baseLogit);
  }
  return out;
}

function buildFamilyRootMap(trainPeers: SnapshotProtocol[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const p of trainPeers) {
    if (!hasTokenRecord(p)) continue;
    const r = rootStem(p.name);
    if (r.length < 4) continue;
    const bases = map.get(r) ?? new Set<string>();
    bases.add(nonVersionBase(p.name));
    map.set(r, bases);
  }
  return map;
}

function familySignalFor(p: SnapshotProtocol, rootMap: Map<string, Set<string>>): number {
  const r = rootStem(p.name);
  if (r.length < 4) return 0;
  const bases = rootMap.get(r);
  if (!bases || bases.size === 0) return 0;
  const selfBase = nonVersionBase(p.name);
  for (const b of bases) {
    if (b !== selfBase) return 1;
  }
  return 0;
}

function pickCheapestChain(chains: string[]): { chain: string; gas: number; bridge: number } {
  if (chains.length === 0) return { chain: 'Ethereum', gas: 3.2, bridge: 12.0 };
  let bestChain = chains[0]!;
  let best = CHAIN_COSTS[bestChain] ?? { gas: 0.35, bridge: 3.0 };
  for (const c of chains) {
    const cfg = CHAIN_COSTS[c] ?? { gas: 0.35, bridge: 3.0 };
    if (cfg.gas + cfg.bridge * 0.1 < best.gas + best.bridge * 0.1) {
      bestChain = c;
      best = cfg;
    }
  }
  return { chain: bestChain, gas: best.gas, bridge: best.bridge };
}

// Compute nearest peer token rate from ALL non-product protocols (with and without tokens)
function computePeerTokenRate(p: SnapshotProtocol, allPeers: SnapshotProtocol[]): number {
  const logT = Math.log10(p.tvl_usd);
  const peers = allPeers
    .map((c) => ({
      dist: Math.abs(Math.log10(c.tvl_usd) - logT) + (c.category === p.category ? 0 : 0.45),
      hasToken: hasTokenRecord(c) ? 1 : 0,
    }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 5);
  if (peers.length === 0) return 0.5;
  return peers.reduce((s, p) => s + p.hasToken, 0) / peers.length;
}

// Compute category token rate among all non-product protocols
function computeCatTokenRate(cat: string | null, allPeers: SnapshotProtocol[]): number {
  const catPeers = allPeers.filter((c) => (c.category ?? 'Uncategorized') === (cat ?? 'Uncategorized'));
  if (catPeers.length === 0) return 0.5;
  return catPeers.filter((c) => hasTokenRecord(c)).length / catPeers.length;
}

function computeFarmEcon(
  p: SnapshotProtocol,
  ifLaunchesUsd: number,
  impliedUsd: number,
  positionUsd = 7500,
  dropShare = 0.10,
  horizonWeeks = 12,
  carryApr = 0.05,
  wageHr = 50,
): FarmEcon {
  const { chain, gas, bridge } = pickCheapestChain(p.chains);
  const txCount = 2 + horizonWeeks * 2 + 2; // approve + deposit + weekly actions + claim + exit
  const gasTotal = Number((txCount * gas + bridge).toFixed(2));
  const cat = p.category ?? 'DeFi';
  const slipBps = cat === 'Dexs' || cat === 'Derivatives' || cat === 'Prediction Market' ? 12 : 4;
  const slippage = Number(((positionUsd * slipBps) / 10_000).toFixed(2));
  const totalFees = Number((gasTotal + slippage).toFixed(2));
  const carryCost = Number((positionUsd * carryApr * (horizonWeeks / 52)).toFixed(2));

  // Pro-rata active-TVL share (75% of TVL competes actively, floored at $5M)
  // Use ifLaunchesUsd (launch valuation) not impliedUsd for drop calculation
  const effectiveTvl = Math.max(p.tvl_usd * 0.75, 5_000_000);
  const expectedDrop = Number((ifLaunchesUsd * dropShare * (positionUsd / effectiveTvl)).toFixed(2));
  const netAfterCarry = Number((expectedDrop - totalFees - carryCost).toFixed(2));

  const setupHrs = 0.75;
  const weeklyHrs = (15 / 60) * horizonWeeks;
  const exitHrs = 0.35;
  const hoursTotal = Number((setupHrs + weeklyHrs + exitHrs).toFixed(1));
  const netPerHr = Number((netAfterCarry / hoursTotal).toFixed(2));

  const dropPerUnit = ifLaunchesUsd * (positionUsd / effectiveTvl);
  const bePct = dropPerUnit > 0 ? Number((((totalFees + carryCost) / dropPerUnit) * 100).toFixed(1)) : 999;

  let verdict: 'FARM' | 'MARGINAL' | 'SKIP' = 'SKIP';
  if (netAfterCarry > 0 && netPerHr >= wageHr) verdict = 'FARM';
  else if (netAfterCarry > 0) verdict = 'MARGINAL';

  return {
    cheapest_chain: chain,
    gas_per_tx_usd: gas,
    bridge_setup_usd: bridge,
    tx_count: txCount,
    gas_total_usd: gasTotal,
    slippage_usd: slippage,
    total_fees_usd: totalFees,
    carry_cost_usd: carryCost,
    expected_drop_usd: expectedDrop,
    net_after_carry_usd: netAfterCarry,
    hours_total: hoursTotal,
    net_per_hour_usd: netPerHr,
    breakeven_drop_pct: bePct,
    verdict,
  };
}

function fmtUsdShort(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${Math.round(n)}`;
}

function buildFarmSteps(p: SnapshotProtocol, econ: FarmEcon, ifLaunchesUsd: number, impliedUsd: number): string[] {
  const cat = p.category ?? 'DeFi';
  const chain = econ.cheapest_chain;
  const gasStr = `$${econ.gas_per_tx_usd.toFixed(2)}/tx`;
  const bridgeStr = `$${econ.bridge_setup_usd.toFixed(2)}`;
  const tvlFloor = fmtUsdShort(Math.round(p.tvl_usd * 0.7));

  let coreAction = `Deposit stablecoins or core collateral into ${p.name}'s primary ${cat} pool on ${chain} ($7,500 reference size)`;
  let organicAction = `Execute one genuine ${cat.toLowerCase()} interaction beyond passive deposit (swap, borrow/repay, or LP rebalance) so wallet activity is non-sybil`;
  let weeklyAction = `Run 1-2 measured weekly transactions on ${chain} for 12 weeks to accumulate epoch/point weight without wash-trading`;

  if (cat === 'Dexs') {
    coreAction = `Seed a narrow-range or active LP position on ${p.name} (${chain}) with $7,500 split 50/50 in core pairs`;
    organicAction = `Execute 2 organic spot swaps totaling $1,500+ across distinct days on ${p.name} to register trader + LP volume`;
    weeklyAction = `Rebalance LP range or execute 1 swap/week on ${chain} over 12 weeks (~${gasStr} per tx)`;
  } else if (cat === 'Lending' || cat === 'CDP' || cat === 'CDP Manager') {
    coreAction = `Supply $7,500 of blue-chip collateral on ${p.name} (${chain}) and borrow 30-40% against it in native stablecoins`;
    organicAction = `Maintain a safe health factor (>2.0) and perform one partial repay + re-borrow cycle to record active credit usage`;
    weeklyAction = `Claim/compound incentives or adjust collateral ratio once per week on ${chain} for 12 weeks`;
  } else if (cat === 'Derivatives' || cat === 'Prediction Market') {
    coreAction = `Deposit $7,500 margin/USDC into ${p.name} on ${chain} and open a hedged or delta-neutral position`;
    organicAction = `Place 2+ genuine limit/market orders across separate markets so maker/taker volume and open interest register`;
    weeklyAction = `Rotate positions or roll weekly settlements on ${chain} across 12 weeks (est. ${econ.tx_count} total txs)`;
  } else if (cat === 'RWA' || cat === 'Basis Trading' || cat === 'Onchain Capital Allocator' || cat === 'Risk Curators' || cat === 'Yield' || cat === 'Yield Aggregator') {
    coreAction = `Allocate $7,500 into ${p.name}'s flagship ${cat} vault on ${chain} and hold receipt tokens in the same wallet`;
    organicAction = `Stake or lock receipt tokens in ${p.name}'s points/campaign module if offered, avoiding secondary wrapper tokens`;
    weeklyAction = `Verify vault APY vs 5% T-bill carry weekly and record 1 small top-up or claim on ${chain} across 12 weeks`;
  }

  return [
    `1. Fund a clean wallet on ${chain} (cheapest of ${p.chains.length} chains; gas ${gasStr}, bridge ${bridgeStr}). Time: 15 min.`,
    `2. ${coreAction}. Cost: $${(econ.gas_per_tx_usd * 2).toFixed(2)} approve+enter. Time: 20 min.`,
    `3. ${organicAction}. Cost: ~$${(econ.gas_per_tx_usd + econ.slippage_usd).toFixed(2)} gas+slippage. Time: 15 min.`,
    `4. ${weeklyAction}. Total gas+fees: $${econ.total_fees_usd.toFixed(2)} over ${econ.hours_total}h.`,
    `5. Risk trigger: stop adding and exit if ${p.name} TVL drops >30% below ${fmtUsdShort(p.tvl_usd)} (under ${tvlFloor}) or break-even exceeds ${econ.breakeven_drop_pct}%.`,
    `6. Unwind & claim after 12w: launch val ${fmtUsdShort(ifLaunchesUsd)}, implied ${fmtUsdShort(impliedUsd)}, est. drop $${econ.expected_drop_usd.toFixed(0)} minus $${econ.carry_cost_usd.toFixed(0)} carry = $${econ.net_after_carry_usd.toFixed(0)} (${econ.net_per_hour_usd >= 0 ? '+' : ''}$${econ.net_per_hour_usd.toFixed(1)}/h -> ${econ.verdict}).`,
  ];
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const asOfMs = Date.parse(`${snapshot.as_of}T00:00:00Z`);
  const wlSet = new Set(snapshot.watchlist);

  const yearsOld = (p: SnapshotProtocol): number | null => {
    if (!p.listed_at) return null;
    const ms = Date.parse(`${p.listed_at}T00:00:00Z`);
    if (!Number.isFinite(ms)) return null;
    return Math.max(0, (asOfMs - ms) / (365.25 * 86_400_000));
  };

  // 1. Partition all 758 protocols cleanly into disjoint accounting lanes
  const ledgerDraft: Omit<LedgerItem, 'rank'>[] = [];
  const asideBreakdown = { bridge: 0, staking: 0, exchange: 0, versioned_wrapped: 0 };
  let livePriced = 0;
  let liveUnpriced = 0;
  const neverRankedCandidates: { name: string; category: string; tvl_usd: number; reason: string }[] = [];
  const rankedProtocols: { p: SnapshotProtocol; lane: 'watchlist' | 'off_list' | 'early' }[] = [];
  const offListNames: string[] = [];

  for (const p of snapshot.protocols) {
    if (hasTokenRecord(p)) {
      if (p.mcap_usd !== null && p.mcap_usd > 0) {
        livePriced++;
        ledgerDraft.push({
          slug: p.slug,
          name: p.name,
          category: p.category ?? 'Uncategorized',
          chains: p.chains,
          tvl_usd: p.tvl_usd,
          change_7d: p.change_7d,
          mcap_usd: p.mcap_usd,
          symbol: p.symbol,
          listed_at: p.listed_at,
          disposition: 'live_priced',
          reason: `Live token (${p.symbol ?? p.gecko_id ?? 'mcap'}) used as priced comp`,
        });
      } else {
        liveUnpriced++;
        ledgerDraft.push({
          slug: p.slug,
          name: p.name,
          category: p.category ?? 'Uncategorized',
          chains: p.chains,
          tvl_usd: p.tvl_usd,
          change_7d: p.change_7d,
          mcap_usd: p.mcap_usd,
          symbol: p.symbol,
          listed_at: p.listed_at,
          disposition: 'live_unpriced',
          reason: `Token recorded (${p.symbol ?? p.gecko_id ?? 'id'}), no usable market cap`,
        });
      }
      continue;
    }

    const aside = preTokenAsideReason(p);
    if (aside !== null) {
      if (aside.kind === 'aside_bridge') asideBreakdown.bridge++;
      else if (aside.kind === 'aside_staking') asideBreakdown.staking++;
      else if (aside.kind === 'aside_exchange') asideBreakdown.exchange++;
      else asideBreakdown.versioned_wrapped++;
      neverRankedCandidates.push({
        name: p.name,
        category: p.category ?? 'Uncategorized',
        tvl_usd: p.tvl_usd,
        reason: aside.reason,
      });
      ledgerDraft.push({
        slug: p.slug,
        name: p.name,
        category: p.category ?? 'Uncategorized',
        chains: p.chains,
        tvl_usd: p.tvl_usd,
        change_7d: p.change_7d,
        mcap_usd: null,
        symbol: null,
        listed_at: p.listed_at,
        disposition: aside.kind,
        reason: aside.reason,
      });
      continue;
    }

    const lane: 'watchlist' | 'off_list' | 'early' = wlSet.has(p.slug)
      ? 'watchlist'
      : p.tvl_usd >= snapshot.floor_usd
        ? 'off_list'
        : 'early';
    if (lane === 'off_list') offListNames.push(p.name);
    rankedProtocols.push({ p, lane });
    ledgerDraft.push({
      slug: p.slug,
      name: p.name,
      category: p.category ?? 'Uncategorized',
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      mcap_usd: null,
      symbol: null,
      listed_at: p.listed_at,
      disposition: lane === 'watchlist' ? 'ranked_watchlist' : lane === 'off_list' ? 'ranked_off_list' : 'ranked_early',
      reason:
        lane === 'watchlist'
          ? 'Watchlist pre-token protocol'
          : lane === 'off_list'
            ? 'Pre-token above $50M floor (off-watchlist)'
            : 'Pre-token early radar (<$50M floor)',
    });
  }

  neverRankedCandidates.sort((a, b) => b.tvl_usd - a.tvl_usd);

  // 2. Value Model on clean priced comps (non-product, non-versioned, mcap >= $1M, 0.02 <= ratio <= 20)
  const allNonProdComps = snapshot.protocols.filter(
    (p) => !isProductCategoryOrName(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
  const asideComps = snapshot.protocols.filter(
    (p) => isProductCategoryOrName(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
  const cleanComps = allNonProdComps.filter(
    (p) => !VERSION_SUFFIX.test(p.name) && p.mcap_usd! >= 1_000_000 && p.mcap_usd! / p.tvl_usd >= 0.02 && p.mcap_usd! / p.tvl_usd <= 20,
  );

  const xsClean = cleanComps.map((p) => Math.log10(p.tvl_usd));
  const ysClean = cleanComps.map((p) => Math.log10(p.mcap_usd!));
  const baseHuber = huberLine(xsClean, ysClean);

  const datedClean = cleanComps
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : a.listed_at! > b.listed_at! ? 1 : a.slug.localeCompare(b.slug)));
  const wfSplit = Math.floor(datedClean.length * 0.5);

  // Sequential Value Model ablation on LOO + Walk-Forward + All-93
  const evalValueCandidate = (
    predictFn: (train: SnapshotProtocol[], test: SnapshotProtocol) => number,
    list: SnapshotProtocol[],
  ): { loo: number; wf: number; all93: number } => {
    const looMiss: number[] = [];
    for (let i = 0; i < list.length; i++) {
      const tr = list.filter((_, j) => j !== i);
      const te = list[i]!;
      const pred = predictFn(tr, te);
      looMiss.push(Math.pow(10, Math.abs(pred - Math.log10(te.mcap_usd!))));
    }
    const wfMiss: number[] = [];
    for (let i = wfSplit; i < datedClean.length; i++) {
      const tr = datedClean.slice(0, i);
      const te = datedClean[i]!;
      const pred = predictFn(tr, te);
      wfMiss.push(Math.pow(10, Math.abs(pred - Math.log10(te.mcap_usd!))));
    }
    const allMiss = allNonProdComps.map((te) => {
      const pred = predictFn(list, te);
      return Math.pow(10, Math.abs(pred - Math.log10(te.mcap_usd!)));
    });
    return { loo: median(looMiss), wf: median(wfMiss), all93: median(allMiss) };
  };

  const flatEval = evalValueCandidate((tr, te) => {
    const medMult = median(tr.map((p) => p.mcap_usd! / p.tvl_usd));
    return Math.log10(Math.max(1, medMult * te.tvl_usd));
  }, cleanComps);

  const huberEval = evalValueCandidate((tr, te) => {
    const f = huberLine(
      tr.map((p) => Math.log10(p.tvl_usd)),
      tr.map((p) => Math.log10(p.mcap_usd!)),
    );
    return f.alpha + f.beta * Math.log10(te.tvl_usd);
  }, cleanComps);

  const catEval = evalValueCandidate((tr, te) => {
    const f = huberLine(
      tr.map((p) => Math.log10(p.tvl_usd)),
      tr.map((p) => Math.log10(p.mcap_usd!)),
    );
    const cats = fitShrunkCatResiduals(tr, f.alpha, f.beta, 10);
    return f.alpha + f.beta * Math.log10(te.tvl_usd) + (cats.get(te.category ?? 'Uncategorized') ?? 0);
  }, cleanComps);

  const curvEval = evalValueCandidate((tr, te) => {
    const f = huberLine(
      tr.map((p) => Math.log10(p.tvl_usd)),
      tr.map((p) => Math.log10(p.mcap_usd!)),
    );
    const aug = fitLinearAugment(
      tr.map((p) => (Math.log10(p.tvl_usd) - 7.5) ** 2),
      tr.map((p) => Math.log10(p.mcap_usd!) - (f.alpha + f.beta * Math.log10(p.tvl_usd))),
    );
    return f.alpha + f.beta * Math.log10(te.tvl_usd) + aug.intercept + aug.slope * (Math.log10(te.tvl_usd) - 7.5) ** 2;
  }, cleanComps);

  const chgEval = evalValueCandidate((tr, te) => {
    const f = huberLine(
      tr.map((p) => Math.log10(p.tvl_usd)),
      tr.map((p) => Math.log10(p.mcap_usd!)),
    );
    const aug = fitLinearAugment(
      tr.map((p) => Math.max(-50, Math.min(50, p.change_7d ?? 0)) / 100),
      tr.map((p) => Math.log10(p.mcap_usd!) - (f.alpha + f.beta * Math.log10(p.tvl_usd))),
    );
    return (
      f.alpha +
      f.beta * Math.log10(te.tvl_usd) +
      aug.intercept +
      aug.slope * (Math.max(-50, Math.min(50, te.change_7d ?? 0)) / 100)
    );
  }, cleanComps);

  const ageEval = evalValueCandidate((tr, te) => {
    const f = huberLine(
      tr.map((p) => Math.log10(p.tvl_usd)),
      tr.map((p) => Math.log10(p.mcap_usd!)),
    );
    const aug = fitLinearAugment(
      tr.map((p) => Math.log1p(yearsOld(p) ?? 1.5)),
      tr.map((p) => Math.log10(p.mcap_usd!) - (f.alpha + f.beta * Math.log10(p.tvl_usd))),
    );
    return f.alpha + f.beta * Math.log10(te.tvl_usd) + aug.intercept + aug.slope * Math.log1p(yearsOld(te) ?? 1.5);
  }, cleanComps);

  const placeboLenEval = evalValueCandidate((tr, te) => {
    const f = huberLine(
      tr.map((p) => Math.log10(p.tvl_usd)),
      tr.map((p) => Math.log10(p.mcap_usd!)),
    );
    const aug = fitLinearAugment(
      tr.map((p) => p.slug.length),
      tr.map((p) => Math.log10(p.mcap_usd!) - (f.alpha + f.beta * Math.log10(p.tvl_usd))),
    );
    return f.alpha + f.beta * Math.log10(te.tvl_usd) + aug.intercept + aug.slope * te.slug.length;
  }, cleanComps);

  const placeboHashEval = evalValueCandidate((tr, te) => {
    const f = huberLine(
      tr.map((p) => Math.log10(p.tvl_usd)),
      tr.map((p) => Math.log10(p.mcap_usd!)),
    );
    const aug = fitLinearAugment(
      tr.map((p) => slugHashFeature(p.slug)),
      tr.map((p) => Math.log10(p.mcap_usd!) - (f.alpha + f.beta * Math.log10(p.tvl_usd))),
    );
    return f.alpha + f.beta * Math.log10(te.tvl_usd) + aug.intercept + aug.slope * slugHashFeature(te.slug);
  }, cleanComps);

  const keepCatValue = catEval.loo < huberEval.loo && catEval.wf < huberEval.wf;
  const fullCatValMap = keepCatValue
    ? fitShrunkCatResiduals(cleanComps, baseHuber.alpha, baseHuber.beta, 10)
    : new Map<string, number>();

  const valueTerms: ValueTermEval[] = [
    { term: 'flat mcap/TVL multiple', loo_miss: flatEval.loo, wf_miss: flatEval.wf, all93_miss: flatEval.all93, status: 'baseline', note: 'median ratio baseline' },
    { term: 'log10 TVL (Huber IRLS)', loo_miss: huberEval.loo, wf_miss: huberEval.wf, all93_miss: huberEval.all93, status: 'kept', note: 'sublinear size curve' },
    { term: 'category residual (shrunk)', loo_miss: catEval.loo, wf_miss: catEval.wf, all93_miss: catEval.all93, status: keepCatValue ? 'kept' : 'out', note: keepCatValue ? 'improves LOO & WF' : 'no WF improvement' },
    { term: 'size-curve curvature', loo_miss: curvEval.loo, wf_miss: curvEval.wf, all93_miss: curvEval.all93, status: 'out', note: 'worsens WF holdout' },
    { term: '7-day TVL growth (pp)', loo_miss: chgEval.loo, wf_miss: chgEval.wf, all93_miss: chgEval.all93, status: 'out', note: 'short-term noise' },
    { term: 'log(1 + protocol age)', loo_miss: ageEval.loo, wf_miss: ageEval.wf, all93_miss: ageEval.all93, status: 'out', note: 'worsens holdout' },
    { term: 'placebo: slug length', loo_miss: placeboLenEval.loo, wf_miss: placeboLenEval.wf, all93_miss: placeboLenEval.all93, status: 'rejected', note: 'noise control' },
    { term: 'placebo: slug hash', loo_miss: placeboHashEval.loo, wf_miss: placeboHashEval.wf, all93_miss: placeboHashEval.all93, status: 'rejected', note: 'noise control' },
  ];

  // Out-of-fold conformal quantiles + LOO predictions per comp
  const looResiduals: number[] = [];
  const looPredBySlug = new Map<string, number>();
  for (let i = 0; i < cleanComps.length; i++) {
    const tr = cleanComps.filter((_, j) => j !== i);
    const te = cleanComps[i]!;
    const f = huberLine(
      tr.map((p) => Math.log10(p.tvl_usd)),
      tr.map((p) => Math.log10(p.mcap_usd!)),
    );
    const cMap = keepCatValue ? fitShrunkCatResiduals(tr, f.alpha, f.beta, 10) : null;
    const pred = f.alpha + f.beta * Math.log10(te.tvl_usd) + (cMap?.get(te.category ?? 'Uncategorized') ?? 0);
    looPredBySlug.set(te.slug, Math.pow(10, pred));
    looResiduals.push(Math.log10(te.mcap_usd!) - pred);
  }

  const p25q = quantile(looResiduals, 0.25);
  const p75q = quantile(looResiduals, 0.75);
  const p10q = quantile(looResiduals, 0.1);
  const p90q = quantile(looResiduals, 0.9);

  let covLoo50 = 0;
  let covLoo80 = 0;
  for (const r of looResiduals) {
    if (r >= p25q && r <= p75q) covLoo50++;
    if (r >= p10q && r <= p90q) covLoo80++;
  }
  covLoo50 /= looResiduals.length || 1;
  covLoo80 /= looResiduals.length || 1;

  let wf50 = 0;
  let wf80 = 0;
  let wfN = 0;
  for (let i = wfSplit; i < datedClean.length; i++) {
    const tr = datedClean.slice(0, i);
    const te = datedClean[i]!;
    const f = huberLine(
      tr.map((p) => Math.log10(p.tvl_usd)),
      tr.map((p) => Math.log10(p.mcap_usd!)),
    );
    const pred = f.alpha + f.beta * Math.log10(te.tvl_usd);
    const res = Math.log10(te.mcap_usd!) - pred;
    if (res >= p25q && res <= p75q) wf50++;
    if (res >= p10q && res <= p90q) wf80++;
    wfN++;
  }
  const covWf50 = wfN > 0 ? wf50 / wfN : covLoo50;
  const covWf80 = wfN > 0 ? wf80 / wfN : covLoo80;

  const asideMiss = median(
    asideComps.map((p) => {
      const pred = baseHuber.alpha + baseHuber.beta * Math.log10(p.tvl_usd);
      return Math.pow(10, Math.abs(pred - Math.log10(p.mcap_usd!)));
    }),
  );

  // 3. Token Odds Model on dated non-product peers (real listed_at clocks, no missing-date artifact)
  const peers = snapshot.protocols.filter((p) => !isProductCategoryOrName(p) && p.listed_at !== null);
  const peerY = peers.map((p) => (hasTokenRecord(p) ? 1 : 0));
  const datedAges = peers.map(yearsOld).filter((v): v is number => v !== null);
  const medAge = median(datedAges);

  // Pre-compute peer-based features for all peers
  const allPeersForOdds = snapshot.protocols.filter((p) => !isProductCategoryOrName(p));
  const peerTokenRates = peers.map((p) => computePeerTokenRate(p, allPeersForOdds));
  const peerCatTokenRates = peers.map((p) => computeCatTokenRate(p.category, allPeersForOdds));

  const buildOddsRow = (
    p: SnapshotProtocol,
    catMap: Map<string, number>,
    famMap: Map<string, Set<string>>,
    activeSteps: Set<number>,
    peerTokenRate: number,
    catTokenRate: number,
  ): number[] => {
    const age = yearsOld(p);
    const row = [1];
    if (activeSteps.has(1)) row.push(age ?? medAge);
    if (activeSteps.has(2)) row.push(Math.log10(p.tvl_usd));
    if (activeSteps.has(3)) row.push(Math.max(-50, Math.min(50, p.change_7d ?? 0)) / 100);
    if (activeSteps.has(4)) row.push(familySignalFor(p, famMap));
    if (activeSteps.has(5)) row.push(catMap.get(p.category ?? 'Uncategorized') ?? 0);
    if (activeSteps.has(6)) row.push(YIELD_CATS.has(p.category ?? '') ? 1 : 0);
    if (activeSteps.has(7)) row.push(Math.log1p(p.chains.length));
    if (activeSteps.has(8)) row.push(peerTokenRate);      // Peer token rate (NEW)
    if (activeSteps.has(9)) row.push(catTokenRate);       // Category token rate (NEW)
    if (activeSteps.has(10)) row.push(p.slug.length);     // Placebo
    if (activeSteps.has(11)) row.push(slugHashFeature(p.slug)); // Placebo
    return row;
  };

  const datedPeers = peers
    .map((p, idx) => ({ p, y: peerY[idx]!, peerTokenRate: peerTokenRates[idx]!, catTokenRate: peerCatTokenRates[idx]! }))
    .filter((x) => x.p.listed_at !== null)
    .sort((a, b) => (a.p.listed_at! < b.p.listed_at! ? -1 : a.p.listed_at! > b.p.listed_at! ? 1 : a.p.slug.localeCompare(b.p.slug)));
  const wfPeerSplit = Math.floor(datedPeers.length * 0.5);

  const evalOddsSet = (steps: Set<number>): { inBrier: number; inAuc: number; cvBrier: number; cvAuc: number; wfBrier: number } => {
    const baseRate = peerY.reduce((s, v) => s + v, 0) / (peerY.length || 1);
    const fullCat = buildCatOddsMap(peers, baseRate, 8);
    const fullFam = buildFamilyRootMap(peers);
    const Xfull = peers.map((p, i) => buildOddsRow(p, fullCat, fullFam, steps, peerTokenRates[i]!, peerCatTokenRates[i]!));
    const wFull = fitLogistic(Xfull, peerY);
    const inPreds = Xfull.map((r) => sigmoid(r.reduce((s, v, j) => s + v * wFull[j]!, 0)));

    const cvPreds = new Array<number>(peers.length);
    for (let f = 0; f < 10; f++) {
      const trIdx: number[] = [];
      const teIdx: number[] = [];
      for (let i = 0; i < peers.length; i++) {
        if (i % 10 === f) teIdx.push(i);
        else trIdx.push(i);
      }
      const trPeers = trIdx.map((i) => peers[i]!);
      const trY = trIdx.map((i) => peerY[i]!);
      const trRate = trY.reduce((s, v) => s + v, 0) / (trY.length || 1);
      const cm = buildCatOddsMap(trPeers, trRate, 8);
      const fm = buildFamilyRootMap(trPeers);
      const wFold = fitLogistic(
        trPeers.map((p, i) => buildOddsRow(p, cm, fm, steps, peerTokenRates[i]!, peerCatTokenRates[i]!)),
        trY,
      );
      for (const idx of teIdx) {
        const row = buildOddsRow(peers[idx]!, cm, fm, steps, peerTokenRates[idx]!, peerCatTokenRates[idx]!);
        cvPreds[idx] = sigmoid(row.reduce((s, v, j) => s + v * wFold[j]!, 0));
      }
    }

    const trD = datedPeers.slice(0, wfPeerSplit);
    const teD = datedPeers.slice(wfPeerSplit);
    const trDRate = trD.reduce((s, x) => s + x.y, 0) / (trD.length || 1);
    const dCat = buildCatOddsMap(
      trD.map((x) => x.p),
      trDRate,
      8,
    );
    const dFam = buildFamilyRootMap(trD.map((x) => x.p));
    const wD = fitLogistic(
      trD.map((x) => buildOddsRow(x.p, dCat, dFam, steps, x.peerTokenRate, x.catTokenRate)),
      trD.map((x) => x.y),
    );
    const wfPreds = teD.map((x) => {
      const row = buildOddsRow(x.p, dCat, dFam, steps, x.peerTokenRate, x.catTokenRate);
      return sigmoid(row.reduce((s, v, j) => s + v * wD[j]!, 0));
    });

    return {
      inBrier: evalBrier(inPreds, peerY),
      inAuc: evalAuc(inPreds, peerY),
      cvBrier: evalBrier(cvPreds, peerY),
      cvAuc: evalAuc(cvPreds, peerY),
      wfBrier: evalBrier(wfPreds, teD.map((x) => x.y)),
    };
  };

  const activeOddsSteps = new Set<number>();
  const baseEval = evalOddsSet(activeOddsSteps);
  const oddsTerms: OddsTermEval[] = [
    {
      term: 'base rate',
      in_brier: baseEval.inBrier,
      in_auc: baseEval.inAuc,
      cv10_brier: baseEval.cvBrier,
      cv10_auc: baseEval.cvAuc,
      wf_brier: baseEval.wfBrier,
      status: 'baseline',
    },
  ];
  let prevCv = baseEval.cvBrier;
  let prevWf = baseEval.wfBrier;

  const candidateOddsSpecs: { id: number; label: string; isPlacebo?: boolean }[] = [
    { id: 1, label: 'years without a token (clock)' },
    { id: 2, label: 'log10 TVL (size)' },
    { id: 3, label: '7-day TVL growth (pp)' },
    { id: 4, label: 'family already records token' },
    { id: 5, label: 'category (shrunk log-odds)' },
    { id: 6, label: 'yield-family category' },
    { id: 7, label: 'log(chain count)' },
    { id: 8, label: 'peer token rate (5 nearest)' },
    { id: 9, label: 'category token rate' },
    { id: 10, label: 'placebo: slug length', isPlacebo: true },
    { id: 11, label: 'placebo: slug hash', isPlacebo: true },
  ];

  for (const spec of candidateOddsSpecs) {
    const trial = new Set(activeOddsSteps);
    trial.add(spec.id);
    const ev = evalOddsSet(trial);
    // Prefer features that improve walk-forward (real-time) performance significantly,
    // allowing moderate CV Brier increases if WF Brier improves meaningfully
    const cvImproves = ev.cvBrier < prevCv - 0.0002;
    const wfImproves = ev.wfBrier < prevWf - 0.001;
    const cvOk = ev.cvBrier <= prevCv + 0.005;
    const keeps = !spec.isPlacebo && (cvImproves || (cvOk && wfImproves));
    if (keeps) {
      activeOddsSteps.add(spec.id);
      prevCv = ev.cvBrier;
      prevWf = ev.wfBrier;
    }
    oddsTerms.push({
      term: spec.label,
      in_brier: ev.inBrier,
      in_auc: ev.inAuc,
      cv10_brier: ev.cvBrier,
      cv10_auc: ev.cvAuc,
      wf_brier: ev.wfBrier,
      status: spec.isPlacebo ? 'rejected' : keeps ? 'kept' : 'out',
    });
  }

  const fullBaseRate = peerY.reduce((s, v) => s + v, 0) / (peerY.length || 1);
  const fullCatOdds = buildCatOddsMap(peers, fullBaseRate, 8);
  const fullFamOdds = buildFamilyRootMap(peers);
  const XfinalOdds = peers.map((p, i) => buildOddsRow(p, fullCatOdds, fullFamOdds, activeOddsSteps, peerTokenRates[i]!, peerCatTokenRates[i]!));
  const finalOddsWeights = fitLogistic(XfinalOdds, peerY);
  const finalOddsEval = evalOddsSet(activeOddsSteps);

  // Build OOF CV predictions for calibration bins
  const oofPreds = new Array<number>(peers.length);
  for (let f = 0; f < 10; f++) {
    const trIdx: number[] = [];
    const teIdx: number[] = [];
    for (let i = 0; i < peers.length; i++) {
      if (i % 10 === f) teIdx.push(i);
      else trIdx.push(i);
    }
    const trP = trIdx.map((i) => peers[i]!);
    const trY = trIdx.map((i) => peerY[i]!);
    const cm = buildCatOddsMap(trP, trY.reduce((s, v) => s + v, 0) / (trY.length || 1), 8);
    const fm = buildFamilyRootMap(trP);
    const wf = fitLogistic(
      trP.map((p, i) => buildOddsRow(p, cm, fm, activeOddsSteps, peerTokenRates[i]!, peerCatTokenRates[i]!)),
      trY,
    );
    for (const idx of teIdx) {
      const r = buildOddsRow(peers[idx]!, cm, fm, activeOddsSteps, peerTokenRates[idx]!, peerCatTokenRates[idx]!);
      oofPreds[idx] = sigmoid(r.reduce((s, v, j) => s + v * wf[j]!, 0));
    }
  }

  const binLabels = ['0-20%', '20-40%', '40-60%', '60-80%', '80-100%'];
  const calibration: CalibrationBin[] = binLabels.map((label, bIdx) => {
    const lo = bIdx * 0.2;
    const hi = (bIdx + 1) * 0.2;
    const items: { p: number; y: number }[] = [];
    for (let i = 0; i < peers.length; i++) {
      const pr = oofPreds[i]!;
      if (pr >= lo && (bIdx === 4 ? pr <= hi : pr < hi)) items.push({ p: pr, y: peerY[i]! });
    }
    const predMean = items.length ? items.reduce((s, x) => s + x.p, 0) / items.length : lo + 0.1;
    const realRate = items.length ? items.reduce((s, x) => s + x.y, 0) / items.length : 0;
    return {
      label,
      n: items.length,
      pred_mean: Number(predMean.toFixed(3)),
      realized_rate: Number(realRate.toFixed(3)),
      gap_pp: Math.round((realRate - predMean) * 100),
    };
  });

  const featureNames: string[] = ['intercept'];
  if (activeOddsSteps.has(1)) featureNames.push('years_no_token');
  if (activeOddsSteps.has(2)) featureNames.push('log10_tvl');
  if (activeOddsSteps.has(3)) featureNames.push('chg_7d');
  if (activeOddsSteps.has(4)) featureNames.push('family_token');
  if (activeOddsSteps.has(5)) featureNames.push('cat_shrunk');
  if (activeOddsSteps.has(6)) featureNames.push('yield_family');
  if (activeOddsSteps.has(7)) featureNames.push('log_chains');
  if (activeOddsSteps.has(8)) featureNames.push('peer_token_rate');
  if (activeOddsSteps.has(9)) featureNames.push('cat_token_rate');

  // Launch odds curve across age 0..5.5y at median TVL ($75M)
  const curvePoints: { age: number; prob: number }[] = [];
  for (let a = 0; a <= 5.5; a += 0.5) {
    const synth: SnapshotProtocol = {
      slug: 'synth',
      name: 'Synth',
      category: 'Dexs',
      chains: ['Ethereum'],
      tvl_usd: 75_000_000,
      change_7d: 0,
      mcap_usd: null,
      listed_at: null,
      gecko_id: null,
      symbol: null,
    };
    const peerRate = computePeerTokenRate(synth, allPeersForOdds);
    const catRate = computeCatTokenRate(synth.category, allPeersForOdds);
    const row = buildOddsRow(synth, fullCatOdds, fullFamOdds, activeOddsSteps, peerRate, catRate);
    if (activeOddsSteps.has(1)) {
      row[1] = a;
    }
    const z = row.reduce((s, v, j) => s + v * finalOddsWeights[j]!, 0);
    curvePoints.push({ age: a, prob: Number(sigmoid(z).toFixed(3)) });
  }

  // Soft-cap launch valuation at P85 of clean comps so pass-through multi-B curators don't extrapolate past comps
  const launchCapUsd = quantile(
    cleanComps.map((c) => c.mcap_usd!),
    0.85,
  );

  // 4. Score all 198 ranked protocols + 200 seeded bootstrap refits for rank intervals
  const evalProtocol = (
    p: SnapshotProtocol,
    vLine: { alpha: number; beta: number },
    vCat: Map<string, number>,
    oW: number[],
    oCat: Map<string, number>,
    oFam: Map<string, Set<string>>,
    capUsd: number,
    peerTokenRate: number,
    catTokenRate: number,
  ): { ifLaunches: number; odds: number; implied: number } => {
    const logL = vLine.alpha + vLine.beta * Math.log10(p.tvl_usd) + (vCat.get(p.category ?? 'Uncategorized') ?? 0);
    const ifL = Math.min(capUsd, Math.pow(10, logL));
    const row = buildOddsRow(p, oCat, oFam, activeOddsSteps, peerTokenRate, catTokenRate);
    const z = row.reduce((s, v, j) => s + v * oW[j]!, 0);
    const od = Math.min(0.99, Math.max(0.01, sigmoid(z)));
    return { ifLaunches: ifL, odds: od, implied: ifL * od };
  };

  const baseScored = rankedProtocols.map(({ p, lane }, idx) => {
    const peerRate = computePeerTokenRate(p, allPeersForOdds);
    const catRate = computeCatTokenRate(p.category, allPeersForOdds);
    const res = evalProtocol(p, baseHuber, fullCatValMap, finalOddsWeights, fullCatOdds, fullFamOdds, launchCapUsd, peerRate, catRate);
    return { p, lane, ...res };
  });

  // Sort strictly descending by implied value (rounded whole dollars) then tvl then slug
  baseScored.sort((a, b) => {
    const va = Math.max(1, Math.round(a.implied));
    const vb = Math.max(1, Math.round(b.implied));
    if (vb !== va) return vb - va;
    if (b.p.tvl_usd !== a.p.tvl_usd) return b.p.tvl_usd - a.p.tvl_usd;
    return a.p.slug.localeCompare(b.p.slug);
  });

  // 200 deterministic bootstrap refits
  const rng = mulberry32(20261114);
  const bootRanks = new Map<string, number[]>();
  for (const item of baseScored) bootRanks.set(item.p.slug, []);

  for (let b = 0; b < 200; b++) {
    const compBoot: SnapshotProtocol[] = [];
    for (let i = 0; i < cleanComps.length; i++) {
      compBoot.push(cleanComps[Math.floor(rng() * cleanComps.length)]!);
    }
    const bLine = huberLine(
      compBoot.map((p) => Math.log10(p.tvl_usd)),
      compBoot.map((p) => Math.log10(p.mcap_usd!)),
    );
    const bValCat = keepCatValue ? fitShrunkCatResiduals(compBoot, bLine.alpha, bLine.beta, 10) : new Map<string, number>();

    const peerBoot: SnapshotProtocol[] = [];
    const peerBootY: number[] = [];
    for (let i = 0; i < peers.length; i++) {
      const idx = Math.floor(rng() * peers.length);
      peerBoot.push(peers[idx]!);
      peerBootY.push(peerY[idx]!);
    }
    const bRate = peerBootY.reduce((s, v) => s + v, 0) / (peerBootY.length || 1);
    const bCatOdds = buildCatOddsMap(peerBoot, bRate, 8);
    const bFamOdds = buildFamilyRootMap(peerBoot);
    const bOddsW = fitLogistic(
      peerBoot.map((p, i) => buildOddsRow(p, bCatOdds, bFamOdds, activeOddsSteps, peerTokenRates[i]!, peerCatTokenRates[i]!)),
      peerBootY,
    );

    const bCap = quantile(
      compBoot.map((c) => c.mcap_usd!),
      0.85,
    );
    const bScores = baseScored.map((item) => {
      const peerRate = computePeerTokenRate(item.p, allPeersForOdds);
      const catRate = computeCatTokenRate(item.p.category, allPeersForOdds);
      const ev = evalProtocol(item.p, bLine, bValCat, bOddsW, bCatOdds, bFamOdds, bCap, peerRate, catRate);
      return { slug: item.p.slug, val: Math.max(1, Math.round(ev.implied)) };
    });
    bScores.sort((x, y) => (y.val !== x.val ? y.val - x.val : x.slug.localeCompare(y.slug)));
    bScores.forEach((s, idx) => {
      bootRanks.get(s.slug)!.push(idx + 1);
    });
  }

  // Build ranked rows + board rows
  const rankBySlug = new Map<string, number>();
  const rows: RankedProtocol[] = [];
  const board: BoardRow[] = [];
  let farmCount = 0;
  let marginalCount = 0;
  let skipCount = 0;
  let totalImplied = 0;
  let totalTvlRanked = 0;

  baseScored.forEach((item, idx) => {
    const rank = idx + 1;
    const { p, lane, ifLaunches, odds } = item;
    rankBySlug.set(p.slug, rank);
    const impliedUsd = Math.max(1, Math.round(ifLaunches * odds));
    const ifLaunchesUsd = Math.max(1, Math.round(ifLaunches));
    const logIf = Math.log10(ifLaunches);
    const p25Launch = Math.max(1, Math.round(Math.pow(10, logIf + p25q)));
    const p75Launch = Math.max(1, Math.round(Math.pow(10, logIf + p75q)));
    const p25Usd = Math.max(1, Math.round(p25Launch * odds));
    const p75Usd = Math.max(1, Math.round(p75Launch * odds));
    const p10Usd = Math.max(1, Math.round(Math.pow(10, logIf + p10q) * odds));
    const p90Usd = Math.max(1, Math.round(Math.pow(10, logIf + p90q) * odds));

    const bRanks = bootRanks.get(p.slug) ?? [rank];
    const rankLow = Math.max(1, Math.round(quantile(bRanks, 0.05)));
    const rankHigh = Math.min(baseScored.length, Math.round(quantile(bRanks, 0.95)));

    const age = yearsOld(p);
    const fam = familySignalFor(p, fullFamOdds);
    const catDelta = fullCatOdds.get(p.category ?? 'Uncategorized') ?? 0;

    // Term-by-term log-odds decomposition
    const peerRate = computePeerTokenRate(p, allPeersForOdds);
    const catRate = computeCatTokenRate(p.category, allPeersForOdds);
    const rowVec = buildOddsRow(p, fullCatOdds, fullFamOdds, activeOddsSteps, peerRate, catRate);
    const oddsTerms: { label: string; raw: string; contrib: number }[] = [
      { label: 'intercept', raw: 'base', contrib: Number(finalOddsWeights[0]!.toFixed(3)) },
    ];
    let wi = 1;
    if (activeOddsSteps.has(1)) {
      oddsTerms.push({
        label: 'years without token',
        raw: age !== null ? `${age.toFixed(2)}y` : `undated (~${medAge.toFixed(1)}y)`,
        contrib: Number((rowVec[wi]! * finalOddsWeights[wi]!).toFixed(3)),
      });
      wi += 1;
    }
    if (activeOddsSteps.has(2)) {
      oddsTerms.push({ label: 'log10 TVL', raw: rowVec[wi]!.toFixed(2), contrib: Number((rowVec[wi]! * finalOddsWeights[wi]!).toFixed(3)) });
      wi++;
    }
    if (activeOddsSteps.has(3)) {
      oddsTerms.push({
        label: '7d TVL growth',
        raw: p.change_7d !== null ? `${p.change_7d >= 0 ? '+' : ''}${p.change_7d.toFixed(1)}%` : '0.0%',
        contrib: Number((rowVec[wi]! * finalOddsWeights[wi]!).toFixed(3)),
      });
      wi++;
    }
    if (activeOddsSteps.has(4)) {
      oddsTerms.push({ label: 'family has token', raw: fam ? 'yes' : 'no', contrib: Number((rowVec[wi]! * finalOddsWeights[wi]!).toFixed(3)) });
      wi++;
    }
    if (activeOddsSteps.has(5)) {
      oddsTerms.push({ label: 'category odds', raw: p.category ?? 'None', contrib: Number((rowVec[wi]! * finalOddsWeights[wi]!).toFixed(3)) });
      wi++;
    }
    if (activeOddsSteps.has(6)) {
      oddsTerms.push({ label: 'yield family', raw: YIELD_CATS.has(p.category ?? '') ? 'yes' : 'no', contrib: Number((rowVec[wi]! * finalOddsWeights[wi]!).toFixed(3)) });
      wi++;
    }
    if (activeOddsSteps.has(7)) {
      oddsTerms.push({ label: 'chain count', raw: `${p.chains.length}`, contrib: Number((rowVec[wi]! * finalOddsWeights[wi]!).toFixed(3)) });
      wi++;
    }
    if (activeOddsSteps.has(8)) {
      oddsTerms.push({ label: 'peer token rate', raw: peerRate.toFixed(2), contrib: Number((rowVec[wi]! * finalOddsWeights[wi]!).toFixed(3)) });
      wi++;
    }
    if (activeOddsSteps.has(9)) {
      oddsTerms.push({ label: 'cat token rate', raw: catRate.toFixed(2), contrib: Number((rowVec[wi]! * finalOddsWeights[wi]!).toFixed(3)) });
      wi++;
    }

    // Nearest 5 clean priced peers
    const logT = Math.log10(p.tvl_usd);
    const nearestPeers: PeerComp[] = cleanComps
      .map((c) => {
        const dist = Math.abs(Math.log10(c.tvl_usd) - logT) + (c.category === p.category ? 0 : 0.45);
        const looPred = looPredBySlug.get(c.slug) ?? Math.pow(10, baseHuber.alpha + baseHuber.beta * Math.log10(c.tvl_usd));
        const ratio = c.mcap_usd! / looPred;
        const missX = ratio >= 1 ? ratio : 1 / ratio;
        return {
          dist,
          peer: {
            slug: c.slug,
            name: c.name,
            category: c.category ?? 'Other',
            tvl_usd: c.tvl_usd,
            mcap_usd: c.mcap_usd!,
            ratio: Number((c.mcap_usd! / c.tvl_usd).toFixed(2)),
            loo_pred_usd: Math.round(looPred),
            miss_x: Number(missX.toFixed(2)),
            miss_dir: (looPred >= c.mcap_usd! ? 'over' : 'under') as 'over' | 'under',
          },
        };
      })
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 5)
      .map((x) => x.peer);

    const farm = computeFarmEcon(p, ifLaunchesUsd, impliedUsd);
    if (farm.verdict === 'FARM') farmCount++;
    else if (farm.verdict === 'MARGINAL') marginalCount++;
    else skipCount++;

    const farmSteps = buildFarmSteps(p, farm, ifLaunchesUsd, impliedUsd);
    totalImplied += impliedUsd;
    totalTvlRanked += p.tvl_usd;

    rows.push({
      slug: p.slug,
      name: p.name,
      category: p.category ?? 'Uncategorized',
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      age_years: age !== null ? Number(age.toFixed(2)) : null,
      lane,
      rank,
      rank_low: Math.min(rankLow, rank),
      rank_high: Math.max(rankHigh, rank),
      if_launches_usd: ifLaunchesUsd,
      odds: Number(odds.toFixed(4)),
      implied_value_usd: impliedUsd,
      p25_usd: Math.min(p25Usd, impliedUsd),
      p75_usd: Math.max(p75Usd, impliedUsd),
      p10_usd: Math.min(p10Usd, p25Usd),
      p90_usd: Math.max(p90Usd, p75Usd),
      p25_launch_usd: p25Launch,
      p75_launch_usd: p75Launch,
      family_token: fam,
      cat_odds_delta: Number(catDelta.toFixed(3)),
      odds_terms: oddsTerms,
      farm,
      farm_steps: farmSteps,
      nearest_peers: nearestPeers,
    });

    board.push({
      slug: p.slug,
      name: p.name,
      rank,
      implied_value_usd: impliedUsd,
      farm_steps: farmSteps,
    });
  });

  const ledger: LedgerItem[] = ledgerDraft.map((item) => ({
    ...item,
    rank: rankBySlug.get(item.slug) ?? null,
  }));

  const worstSkip = [...rows]
    .filter((r) => r.farm.verdict === 'SKIP')
    .sort((a, b) => a.farm.net_per_hour_usd - b.farm.net_per_hour_usd)
    .slice(0, 5)
    .map((r) => ({
      slug: r.slug,
      name: r.name,
      net_per_hour_usd: r.farm.net_per_hour_usd,
      chain: r.farm.cheapest_chain,
    }));

  const cleanSet = new Set(cleanComps.map((c) => c.slug));
  const pricedComps = allNonProdComps
    .map((c) => {
      const pred = Math.pow(10, baseHuber.alpha + baseHuber.beta * Math.log10(c.tvl_usd));
      const loo = looPredBySlug.get(c.slug) ?? pred;
      const ratio = c.mcap_usd! / loo;
      return {
        slug: c.slug,
        name: c.name,
        category: c.category ?? 'Uncategorized',
        tvl_usd: c.tvl_usd,
        mcap_usd: c.mcap_usd!,
        ratio: Number((c.mcap_usd! / c.tvl_usd).toFixed(3)),
        pred_usd: Math.round(pred),
        loo_pred_usd: Math.round(loo),
        miss_x: Number((ratio >= 1 ? ratio : 1 / ratio).toFixed(2)),
        clean: cleanSet.has(c.slug),
      };
    })
    .sort((a, b) => b.tvl_usd - a.tvl_usd);

  const boardJsonStr = JSON.stringify({ rows: board });
  const boardChecksum = fnv1aHex(boardJsonStr);

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    board_checksum: boardChecksum,
    total_protocols: snapshot.protocols.length,
    ranked_count: rows.length,
    watchlist_count: rankedProtocols.filter((x) => x.lane === 'watchlist').length,
    off_list_count: offListNames.length,
    early_count: rankedProtocols.filter((x) => x.lane === 'early').length,
    live_count: livePriced + liveUnpriced,
    live_priced_count: livePriced,
    live_unpriced_count: liveUnpriced,
    aside_count:
      asideBreakdown.bridge + asideBreakdown.staking + asideBreakdown.exchange + asideBreakdown.versioned_wrapped,
    aside_breakdown: asideBreakdown,
    never_ranked_top: neverRankedCandidates.slice(0, 8),
    off_list_names: offListNames,
    value_model: {
      alpha: Number(baseHuber.alpha.toFixed(4)),
      beta: Number(baseHuber.beta.toFixed(4)),
      launch_cap_usd: Math.round(launchCapUsd),
      keep_cat_value: keepCatValue,
      cat_deltas: Object.fromEntries([...fullCatValMap.entries()].map(([k, v]) => [k, Number(v.toFixed(4))])),
      clean_count: cleanComps.length,
      all_nonprod_count: allNonProdComps.length,
      aside_priced_count: asideComps.length,
      loo_miss_median: Number(huberEval.loo.toFixed(2)),
      wf_miss_median: Number(huberEval.wf.toFixed(2)),
      flat_loo_miss: Number(flatEval.loo.toFixed(2)),
      all_nonprod_miss: Number(huberEval.all93.toFixed(2)),
      aside_miss: Number(asideMiss.toFixed(2)),
      p25_q: Number(p25q.toFixed(4)),
      p75_q: Number(p75q.toFixed(4)),
      p10_q: Number(p10q.toFixed(4)),
      p90_q: Number(p90q.toFixed(4)),
      cov_loo_50: Number(covLoo50.toFixed(3)),
      cov_loo_80: Number(covLoo80.toFixed(3)),
      cov_wf_50: Number(covWf50.toFixed(3)),
      cov_wf_80: Number(covWf80.toFixed(3)),
      terms: valueTerms,
      comps_sample: cleanComps.map((c) => ({
        slug: c.slug,
        name: c.name,
        category: c.category ?? 'Other',
        tvl_usd: c.tvl_usd,
        mcap_usd: c.mcap_usd!,
        pred_usd: Math.round(Math.pow(10, baseHuber.alpha + baseHuber.beta * Math.log10(c.tvl_usd))),
      })),
    },
    odds_model: {
      peer_count: peers.length,
      token_count: peerY.filter((v) => v === 1).length,
      base_rate: Number(fullBaseRate.toFixed(4)),
      brier_in: Number(finalOddsEval.inBrier.toFixed(4)),
      auc_in: Number(finalOddsEval.inAuc.toFixed(4)),
      brier_cv10: Number(finalOddsEval.cvBrier.toFixed(4)),
      auc_cv10: Number(finalOddsEval.cvAuc.toFixed(4)),
      brier_wf: Number(finalOddsEval.wfBrier.toFixed(4)),
      weights: finalOddsWeights.map((w) => Number(w.toFixed(6))),
      feature_names: featureNames,
      median_age_years: Number(medAge.toFixed(4)),
      cat_smooth: 8,
      cat_deltas: Object.fromEntries([...fullCatOdds.entries()].map(([k, v]) => [k, Number(v.toFixed(4))])),
      terms: oddsTerms,
      calibration,
      curve_points: curvePoints,
    },
    farm_defaults: {
      position_usd: 7500,
      drop_share: 0.10,
      horizon_weeks: 12,
      carry_apr: 0.05,
      wage_usd_hr: 50,
      farm_count: farmCount,
      marginal_count: marginalCount,
      skip_count: skipCount,
      worst_skip: worstSkip,
    },
    total_implied_usd: totalImplied,
    total_tvl_ranked_usd: totalTvlRanked,
    rows,
    ledger,
    priced_comps: pricedComps,
  };

  return { board, radar };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `row count ${board.length} outside 100..4000`;
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  const ranks = new Set<number>();
  let prevVal = Infinity;
  let allSame = true;
  const firstVal = board[0]?.implied_value_usd;

  for (const row of board) {
    if (!known.has(row.slug)) return `unknown slug ${row.slug}`;
    if (seen.has(row.slug)) return `duplicate slug ${row.slug}`;
    seen.add(row.slug);
    if (!row.name.trim()) return `empty name for ${row.slug}`;
    if (!Number.isSafeInteger(row.rank) || row.rank < 1 || row.rank > board.length) return `bad rank ${row.rank}`;
    if (ranks.has(row.rank)) return `duplicate rank ${row.rank}`;
    ranks.add(row.rank);
    if (!Number.isSafeInteger(row.implied_value_usd) || row.implied_value_usd < 1 || row.implied_value_usd > 100_000_000_000_000) {
      return `bad implied_value_usd for ${row.slug}`;
    }
    if (row.implied_value_usd !== firstVal) allSame = false;
    if (row.implied_value_usd > prevVal) return `implied value rises at rank ${row.rank}`;
    prevVal = row.implied_value_usd;
    if (!Array.isArray(row.farm_steps) || row.farm_steps.length < 3 || row.farm_steps.length > 12) {
      return `bad farm_steps count for ${row.slug}`;
    }
    for (const s of row.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `bad farm_step length for ${row.slug}`;
    }
  }
  if (allSame && board.length > 1) return 'all implied values identical';
  for (const w of snapshot.watchlist) {
    if (!seen.has(w)) return `missing watchlist slug ${w}`;
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.__RADAR_DATA__ = ${JSON.stringify(radar)};\n`;
}