// Token Radar statistical valuation, calibrated odds & carry-hurdled farm model.
// Standard-library TypeScript for Node 22+; deterministic; zero hardcoded protocol names.

import { createHash } from 'node:crypto';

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

export interface TermStep {
  term: string;
  metric_a: string;
  metric_b: string;
  metric_c: string;
  state: 'BASELINE' | 'KEPT' | 'OUT' | 'REJECTED';
}

export interface FarmEconomics {
  position_usd: number;
  horizon_weeks: number;
  drop_share: number;
  carry_rate: number;
  expected_capture_usd: number;
  gas_usd: number;
  slippage_usd: number;
  carry_cost_usd: number;
  net_after_carry_usd: number;
  hours_required: number;
  net_per_hour: number;
  cheapest_chain: string;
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
  tier: 'watchlist' | 'off_list' | 'early';
  rank: number;
  boot_rank_low: number;
  boot_rank_high: number;
  if_launches_usd: number;
  curve_base_usd: number;
  cat_multiplier: number;
  odds: number;
  implied_value_usd: number;
  implied_p25_usd: number;
  implied_p75_usd: number;
  implied_p10_usd: number;
  implied_p90_usd: number;
  odds_terms: { label: string; value: string; delta: number }[];
  nearest_peers: { slug: string; name: string; category: string; tvl_usd: number; mcap_usd: number | null; has_token: boolean }[];
  farm: FarmEconomics;
  farm_steps: string[];
}

export interface LedgerEntry {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  listed_at: string | null;
  change_7d: number | null;
  gecko_id: string | null;
  symbol: string | null;
  bucket: 'watchlist' | 'off_list' | 'early' | 'priced_comp' | 'live_unpriced' | 'aside';
  aside_reason: string | null;
  rank: number | null;
  implied_value_usd: number | null;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  total_protocols: number;
  ranked_count: number;
  watchlist_count: number;
  off_list_count: number;
  early_count: number;
  priced_comp_count: number;
  all_priced_count: number;
  clean_comp_count: number;
  live_unpriced_count: number;
  live_count: number;
  aside_count: number;
  aside_breakdown: { bridge: number; staking: number; cex: number; version_wrap: number };
  board_checksum: string;
  total_implied_usd: number;
  value_model: {
    alpha: number;
    beta: number;
    cap_usd: number;
    cap_pctl: number;
    cat_prior: number;
    loo_miss_clean: number;
    wf_miss_clean: number;
    loo_miss_all: number;
    wf_miss_all: number;
    flat_loo_miss: number;
    band_p25_p75_cov_loo: number;
    band_p10_p90_cov_loo: number;
    band_p25_p75_cov_wf: number;
    band_p10_p90_cov_wf: number;
    terms: TermStep[];
    comps: { slug: string; name: string; category: string; tvl_usd: number; mcap_usd: number; clean: boolean }[];
    cat_offsets: Record<string, number>;
  };
  odds_model: {
    cohort_size: number;
    cohort_tokens: number;
    base_rate: number;
    base_brier: number;
    in_brier: number;
    in_auc: number;
    cv_brier: number;
    cv_auc: number;
    wf_brier: number;
    wf_auc: number;
    weights: number[];
    terms: TermStep[];
    calibration: { bin_pred: number; bin_actual: number; count: number }[];
  };
  farm_summary: {
    position_usd: number;
    horizon_weeks: number;
    drop_share: number;
    carry_rate: number;
    wage_bar_hr: number;
    farm_count: number;
    marginal_count: number;
    skip_count: number;
  };
  rows: RankedProtocol[];
  ledger: LedgerEntry[];
}

const ASIDE_CATS = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);
const EXCH_RE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
const VER_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAP_RE = /\b(wrapped|staked|staking)\b/i;

const GENERIC_ROOTS = new Set([
  'the', 'on', 'defi', 'protocol', 'finance', 'network', 'swap', 'yield', 'liquid',
  'vault', 'chain', 'capital', 'bridge', 'staking', 'restaking', 'dao', 'labs',
  'money', 'market', 'coin', 'open', 'hyper', 'super', 'meta', 'omni', 'multi',
  'cross', 'zero',
]);

const CHAIN_GAS_TX_USD: Record<string, number> = {
  Solana: 0.25,
  Sui: 0.25,
  Aptos: 0.25,
  Base: 0.35,
  Arbitrum: 0.40,
  Optimism: 0.35,
  Polygon: 0.30,
  Avalanche: 0.45,
  Binance: 0.45,
  Monad: 0.35,
  'Hyperliquid L1': 0.35,
  Linea: 0.45,
  Scroll: 0.45,
  Plasma: 0.35,
  Sonic: 0.30,
  Berachain: 0.40,
  Ink: 0.35,
  CORE: 0.35,
  Tron: 0.80,
  Ethereum: 6.50,
  Bitcoin: 4.50,
};

export function parseSnapshot(raw: string): Snapshot {
  const s = JSON.parse(raw) as Snapshot;
  if (!s || !Array.isArray(s.protocols) || !Array.isArray(s.watchlist)) {
    throw new Error('Invalid snapshot structure');
  }
  return s;
}

function asideReasonFor(p: SnapshotProtocol): string | null {
  if (p.category && ASIDE_CATS.has(p.category)) return p.category;
  if (EXCH_RE.test(p.name)) return 'Exchange';
  if (WRAP_RE.test(p.name)) return 'Wrapped/Staked';
  if (VER_RE.test(p.name)) return 'Versioned';
  return null;
}

function isCatExcludedForOdds(p: SnapshotProtocol): boolean {
  if (p.category && ASIDE_CATS.has(p.category)) return true;
  if (EXCH_RE.test(p.name)) return true;
  if (WRAP_RE.test(p.name)) return true;
  return false;
}

function ageYearsAt(listedAt: string | null, asOfMs: number): number | null {
  if (!listedAt) return null;
  const ms = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(ms)) return null;
  return Math.max(0.02, (asOfMs - ms) / (365.25 * 86_400_000));
}

function rootFamilyKey(name: string): string {
  const cleaned = name.toLowerCase().replace(VER_RE, '').trim();
  const words = cleaned.split(/[\s\-:]+/).filter(Boolean);
  if (words.length === 0) return cleaned;
  if (words[0].length >= 4 && !GENERIC_ROOTS.has(words[0])) return words[0];
  return words.slice(0, 2).join(' ');
}

function median(vals: number[]): number {
  if (vals.length === 0) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function quantile(vals: number[], q: number): number {
  if (vals.length === 0) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.min(s.length - 1, lo + 1);
  return s[lo]! + (pos - lo) * (s[hi]! - s[lo]!);
}

function missRatio(predLog: number, trueLog: number): number {
  return Math.pow(10, Math.abs(predLog - trueLog));
}

function slugHash01(slug: string): number {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000 - 0.5;
}

function sigmoid(z: number): number {
  return z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
}

function huberLine(xs: number[], ys: number[], delta = 0.45, iters = 30): [number, number] {
  const n = xs.length;
  if (n === 0) return [4.0, 0.4];
  const w = new Array<number>(n).fill(1);
  let a = 0;
  let b = 0.45;
  for (let it = 0; it < iters; it++) {
    let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) {
      const wi = w[i]!;
      sw += wi;
      sx += wi * xs[i]!;
      sy += wi * ys[i]!;
      sxx += wi * xs[i]! * xs[i]!;
      sxy += wi * xs[i]! * ys[i]!;
    }
    const mx = sx / sw;
    const my = sy / sw;
    const denom = sxx - sw * mx * mx;
    b = denom > 1e-12 ? (sxy - sw * mx * my) / denom : 0;
    a = my - b * mx;
    for (let i = 0; i < n; i++) {
      const r = Math.abs(ys[i]! - (a + b * xs[i]!));
      w[i] = r <= delta ? 1 : delta / r;
    }
  }
  return [a, b];
}

function fitHuberMulti(X: number[][], y: number[], delta = 0.45, ridge = 1e-2, iters = 25): number[] {
  const n = X.length;
  const p = X[0]!.length;
  let w = new Array<number>(p).fill(0);
  const weights = new Array<number>(n).fill(1);
  for (let it = 0; it < iters; it++) {
    const A = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    const b = new Array<number>(p).fill(0);
    for (let i = 0; i < n; i++) {
      const wi = weights[i]!;
      const row = X[i]!;
      for (let j = 0; j < p; j++) {
        b[j] += wi * row[j]! * y[i]!;
        for (let k = 0; k < p; k++) A[j]![k] += wi * row[j]! * row[k]!;
      }
    }
    for (let j = 1; j < p; j++) A[j]![j] += ridge;
    A[0]![0] += 1e-6;
    w = solveLinear(A, b);
    for (let i = 0; i < n; i++) {
      let pred = 0;
      for (let j = 0; j < p; j++) pred += w[j]! * X[i]![j]!;
      const r = Math.abs(y[i]! - pred);
      weights[i] = r <= delta ? 1 : delta / r;
    }
  }
  return w;
}

function solveLinear(A: number[][], b: number[]): number[] {
  const p = b.length;
  const M = A.map((row) => [...row]);
  const rhs = [...b];
  for (let j = 0; j < p; j++) {
    let piv = j;
    for (let r = j + 1; r < p; r++) {
      if (Math.abs(M[r]![j]!) > Math.abs(M[piv]![j]!)) piv = r;
    }
    [M[j], M[piv]] = [M[piv]!, M[j]!];
    [rhs[j], rhs[piv]] = [rhs[piv]!, rhs[j]!];
    const d = Math.abs(M[j]![j]!) < 1e-12 ? 1e-12 : M[j]![j]!;
    for (let k = j; k < p; k++) M[j]![k] /= d;
    rhs[j] /= d;
    for (let r = 0; r < p; r++) {
      if (r === j) continue;
      const f = M[r]![j]!;
      for (let k = j; k < p; k++) M[r]![k] -= f * M[j]![k]!;
      rhs[r] -= f * rhs[j]!;
    }
  }
  return rhs;
}

function fitLogistic(X: number[][], y: number[], l2 = 2.0, maxIter = 40): number[] {
  const n = X.length;
  const p = X[0]!.length;
  const w = new Array<number>(p).fill(0);
  let pos = 0;
  for (const yi of y) pos += yi;
  const base = Math.min(0.99, Math.max(0.01, pos / n));
  w[0] = Math.log(base / (1 - base));

  for (let it = 0; it < maxIter; it++) {
    const grad = new Array<number>(p).fill(0);
    const H = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    for (let i = 0; i < n; i++) {
      const row = X[i]!;
      let z = 0;
      for (let j = 0; j < p; j++) z += w[j]! * row[j]!;
      const prob = sigmoid(z);
      const err = prob - y[i]!;
      const wt = Math.max(1e-6, prob * (1 - prob));
      for (let j = 0; j < p; j++) {
        grad[j] += err * row[j]!;
        for (let k = 0; k < p; k++) H[j]![k] += wt * row[j]! * row[k]!;
      }
    }
    for (let j = 1; j < p; j++) {
      grad[j] += l2 * w[j]!;
      H[j]![j] += l2;
    }
    H[0]![0] += 1e-6;
    const step = solveLinear(H, grad);
    let norm = 0;
    for (let j = 0; j < p; j++) {
      w[j] -= step[j]!;
      norm += Math.abs(step[j]!);
    }
    if (norm < 1e-6) break;
  }
  return w;
}

function predictDot(w: number[], x: number[]): number {
  let s = 0;
  for (let j = 0; j < w.length; j++) s += w[j]! * x[j]!;
  return s;
}

function brierScore(preds: number[], ys: number[]): number {
  let sum = 0;
  for (let i = 0; i < ys.length; i++) {
    const d = preds[i]! - ys[i]!;
    sum += d * d;
  }
  return sum / ys.length;
}

function rocAuc(preds: number[], ys: number[]): number {
  const pos: number[] = [];
  const neg: number[] = [];
  for (let i = 0; i < ys.length; i++) (ys[i] ? pos : neg).push(preds[i]!);
  if (pos.length === 0 || neg.length === 0) return 0.5;
  let wins = 0;
  for (const a of pos) {
    for (const b of neg) wins += a > b ? 1 : a === b ? 0.5 : 0;
  }
  return wins / (pos.length * neg.length);
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function formatUsdShort(v: number): string {
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}k`;
  return `$${Math.round(v)}`;
}

function buildFarmDetails(
  p: SnapshotProtocol,
  impliedValue: number,
  odds: number,
  position = 15000,
  weeks = 12,
  dropShare = 0.10,
  carryRate = 0.0525,
  wageBar = 50,
): { econ: FarmEconomics; steps: string[] } {
  const chains = p.chains.length > 0 ? p.chains : ['Ethereum'];
  let cheapestChain = chains[0]!;
  let txGas = CHAIN_GAS_TX_USD[cheapestChain] ?? 1.25;
  for (const ch of chains) {
    const g = CHAIN_GAS_TX_USD[ch] ?? 1.25;
    if (g < txGas) {
      txGas = g;
      cheapestChain = ch;
    }
  }

  const cat = p.category || 'DeFi';
  const activeStyle = /Dexs|Derivatives|Prediction|Leverage|Basis/i.test(cat);
  const vaultStyle = /Yield|Curator|Allocator|Lending|CDP|RWA/i.test(cat);
  const txCount = activeStyle ? 10 : vaultStyle ? 6 : 7;
  const gasUsd = Math.round(txGas * txCount);

  const slipBps = activeStyle ? 0.0032 : 0.0018;
  const slippageUsd = Math.round(position * slipBps);
  const carryCostUsd = Math.round(position * carryRate * (weeks / 52));

  // Pro-rata pool share diluted by 10% organic TVL inflow over the 12-week epoch
  const effectiveTvl = Math.max(p.tvl_usd, 1_000_000) * 1.10 + position;
  const share = position / effectiveTvl;
  const expectedCaptureUsd = Math.round(impliedValue * dropShare * share);
  const netAfterCarryUsd = expectedCaptureUsd - gasUsd - slippageUsd - carryCostUsd;

  const hoursRequired = Number((activeStyle ? 6.5 : vaultStyle ? 3.5 : 4.5).toFixed(1));
  const netPerHour = Number((netAfterCarryUsd / hoursRequired).toFixed(1));

  let verdict: 'FARM' | 'MARGINAL' | 'SKIP' = 'SKIP';
  if (netAfterCarryUsd > 0 && netPerHour >= wageBar) verdict = 'FARM';
  else if (netAfterCarryUsd > 0) verdict = 'MARGINAL';

  const posLabel = formatUsdShort(position);
  const tvlLabel = formatUsdShort(p.tvl_usd);
  const chgText = p.change_7d === null ? 'flat 7d TVL' : `${p.change_7d >= 0 ? '+' : ''}${p.change_7d.toFixed(1)}% 7d TVL`;
  const ageText = p.listed_at ? `tracked since ${p.listed_at}` : 'unlisted launch date';

  const step1 = `Route ${posLabel} via ${cheapestChain} (${chains.length} chain${chains.length > 1 ? 's' : ''}, ~$${txGas.toFixed(2)}/tx) to avoid higher-gas execution; verify no existing live token before deposit.`;
  const step2 = activeStyle
    ? `Deploy ${posLabel} into core ${cat} pools or active orderbooks on ${cheapestChain} (~$${slippageUsd} entry/exit spread across ${txCount} txs) rather than idle single-sided balances.`
    : `Allocate ${posLabel} into primary ${cat} vaults/markets on ${cheapestChain} (~$${slippageUsd} round-trip friction across ${txCount} txs) with liquid collateral to preserve exit speed.`;
  const step3 = `Hold for ${weeks} weeks (${hoursRequired}h total work); expected ${Math.round(dropShare * 100)}% airdrop share over ${tvlLabel} TVL yields ~$${expectedCaptureUsd} EV capture at ${(odds * 100).toFixed(0)}% launch odds.`;
  const step4 = `Deduct ~$${gasUsd} gas, ~$${slippageUsd} slippage, and ~$${carryCostUsd} T-bill carry (${(carryRate * 100).toFixed(2)}%/yr) -> $${netAfterCarryUsd >= 0 ? '+' : ''}${netAfterCarryUsd} net ($${netPerHour}/h vs $${wageBar}/h bar: ${verdict}).`;
  const step5 = p.change_7d !== null && p.change_7d < -10
    ? `Watch TVL outflow (${chgText}, ${ageText}): exit immediately if TVL drops >25% or dilution pushes pro-rata capture below $${gasUsd + carryCostUsd} break-even.`
    : `Rebalance biweekly while monitoring ${chgText} (${ageText}); unwind if TVL doubles without points multiplier or after token TGE snapshot.`;

  return {
    econ: {
      position_usd: position,
      horizon_weeks: weeks,
      drop_share: dropShare,
      carry_rate: carryRate,
      expected_capture_usd: expectedCaptureUsd,
      gas_usd: gasUsd,
      slippage_usd: slippageUsd,
      carry_cost_usd: carryCostUsd,
      net_after_carry_usd: netAfterCarryUsd,
      hours_required: hoursRequired,
      net_per_hour: netPerHour,
      cheapest_chain: cheapestChain,
      verdict,
    },
    steps: [step1, step2, step3, step4, step5],
  };
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const asOfMs = Date.parse(`${snapshot.as_of}T00:00:00Z`);
  const wlSet = new Set(snapshot.watchlist);

  // 1. Accounting across all 758 protocols
  const preToken: SnapshotProtocol[] = [];
  const pricedCompsAll: SnapshotProtocol[] = [];
  const asideBreakdown = { bridge: 0, staking: 0, cex: 0, version_wrap: 0 };
  let allPricedCount = 0;
  let liveUnpricedCount = 0;

  for (const p of snapshot.protocols) {
    const hasTok = p.gecko_id !== null || p.symbol !== null;
    const aside = asideReasonFor(p);
    if (hasTok) {
      if (p.mcap_usd !== null && p.mcap_usd > 0) {
        allPricedCount++;
        if (!aside) pricedCompsAll.push(p);
      } else {
        liveUnpricedCount++;
      }
    } else if (aside) {
      if (aside === 'Bridge' || aside === 'Canonical Bridge') asideBreakdown.bridge++;
      else if (aside === 'CEX' || aside === 'Exchange') asideBreakdown.cex++;
      else if (/Staking|Restak/i.test(aside)) asideBreakdown.staking++;
      else asideBreakdown.version_wrap++;
    } else {
      preToken.push(p);
    }
  }

  // 2. Value Model (Huber IRLS on non-aside priced comps + shrunk category residuals)
  const pricedX = pricedCompsAll.map((p) => Math.log10(p.tvl_usd));
  const pricedY = pricedCompsAll.map((p) => Math.log10(p.mcap_usd!));
  const [alpha, beta] = huberLine(pricedX, pricedY, 0.45, 30);

  const cleanFlags = pricedCompsAll.map((p, i) => missRatio(alpha + beta * pricedX[i]!, pricedY[i]!) <= 4.0);
  const cleanComps = pricedCompsAll.filter((_, i) => cleanFlags[i]);
  const capPctl = 0.85;
  const capUsd = Math.round(quantile(pricedCompsAll.map((p) => p.mcap_usd!), capPctl));

  const CAT_PRIOR = 6;
  function fitValueModel(train: SnapshotProtocol[]) {
    const xs = train.map((p) => Math.log10(p.tvl_usd));
    const ys = train.map((p) => Math.log10(p.mcap_usd!));
    const [a, b] = huberLine(xs, ys, 0.45, 30);
    const catRes = new Map<string, number[]>();
    for (let i = 0; i < train.length; i++) {
      const cat = train[i]!.category || 'Other';
      const arr = catRes.get(cat) || [];
      arr.push(ys[i]! - (a + b * xs[i]!));
      catRes.set(cat, arr);
    }
    const catOffsets: Record<string, number> = {};
    for (const [cat, arr] of catRes.entries()) {
      const medR = median(arr);
      catOffsets[cat] = (arr.length / (arr.length + CAT_PRIOR)) * medR;
    }
    return { a, b, catOffsets };
  }

  const valFull = fitValueModel(pricedCompsAll);

  // LOO & Walk-Forward evaluation for Value Model
  const flatLoo: number[] = [];
  const curveLoo: number[] = [];
  const catLoo: number[] = [];
  const curvLoo: number[] = [];
  const chgLoo: number[] = [];
  const ageLoo: number[] = [];
  const placeboLenLoo: number[] = [];
  const cleanCurveLoo: number[] = [];
  const cleanCatLoo: number[] = [];
  const looResiduals: number[] = [];

  for (let i = 0; i < pricedCompsAll.length; i++) {
    const target = pricedCompsAll[i]!;
    const train = pricedCompsAll.filter((_, idx) => idx !== i);
    const ty = Math.log10(target.mcap_usd!);
    const tx = Math.log10(target.tvl_usd);

    // Flat ratio
    const flatRatio = median(train.map((p) => p.mcap_usd! / p.tvl_usd));
    flatLoo.push(missRatio(Math.log10(Math.max(1, target.tvl_usd * flatRatio)), ty));

    // Huber curve + cat
    const m = fitValueModel(train);
    const predCurve = m.a + m.b * tx;
    const predCat = predCurve + (m.catOffsets[target.category || 'Other'] ?? 0);
    curveLoo.push(missRatio(predCurve, ty));
    catLoo.push(missRatio(predCat, ty));
    looResiduals.push(ty - predCat);
    if (cleanFlags[i]) {
      cleanCurveLoo.push(missRatio(predCurve, ty));
      cleanCatLoo.push(missRatio(predCat, ty));
    }

    // Extra candidates tested against Huber multi
    const trXCurv = train.map((p) => { const lx = Math.log10(p.tvl_usd) - 7.5; return [1, lx, lx * lx]; });
    const trY = train.map((p) => Math.log10(p.mcap_usd!));
    const wCurv = fitHuberMulti(trXCurv, trY);
    const lxT = tx - 7.5;
    curvLoo.push(missRatio(predictDot(wCurv, [1, lxT, lxT * lxT]), ty));

    const trXChg = train.map((p) => [1, Math.log10(p.tvl_usd) - 7.5, Math.max(-0.5, Math.min(1, (p.change_7d ?? 0) / 100))]);
    const wChg = fitHuberMulti(trXChg, trY);
    chgLoo.push(missRatio(predictDot(wChg, [1, lxT, Math.max(-0.5, Math.min(1, (target.change_7d ?? 0) / 100))]), ty));

    const trAge = train.filter((p) => p.listed_at);
    const wAge = fitHuberMulti(
      trAge.map((p) => [1, Math.log10(p.tvl_usd) - 7.5, Math.log1p(ageYearsAt(p.listed_at, asOfMs) ?? 1)]),
      trAge.map((p) => Math.log10(p.mcap_usd!)),
    );
    ageLoo.push(missRatio(predictDot(wAge, [1, lxT, Math.log1p(ageYearsAt(target.listed_at, asOfMs) ?? 1)]), ty));

    const trXPl = train.map((p) => [1, Math.log10(p.tvl_usd) - 7.5, (p.slug.length - 12) / 10]);
    const wPl = fitHuberMulti(trXPl, trY);
    placeboLenLoo.push(missRatio(predictDot(wPl, [1, lxT, (target.slug.length - 12) / 10]), ty));
  }

  // Value Walk-Forward on dated priced comps
  const datedPriced = pricedCompsAll
    .map((p, idx) => ({ p, clean: cleanFlags[idx]! }))
    .filter((d) => d.p.listed_at !== null)
    .sort((a, b) => a.p.listed_at!.localeCompare(b.p.listed_at!) || a.p.slug.localeCompare(b.p.slug));
  const valWfStart = Math.floor(datedPriced.length * 0.65);

  const wfFlat: number[] = [], wfCurve: number[] = [], wfCat: number[] = [], wfCurv: number[] = [];
  const wfChg: number[] = [], wfAge: number[] = [], wfPl: number[] = [];
  const wfCleanCat: number[] = [], wfResiduals: number[] = [];

  for (let i = valWfStart; i < datedPriced.length; i++) {
    const train = datedPriced.slice(0, i).map((d) => d.p);
    const target = datedPriced[i]!.p;
    const isClean = datedPriced[i]!.clean;
    const ty = Math.log10(target.mcap_usd!);
    const tx = Math.log10(target.tvl_usd);
    const lxT = tx - 7.5;

    const flatRatio = median(train.map((p) => p.mcap_usd! / p.tvl_usd));
    wfFlat.push(missRatio(Math.log10(Math.max(1, target.tvl_usd * flatRatio)), ty));

    const m = fitValueModel(train);
    const pCurve = m.a + m.b * tx;
    const pCat = pCurve + (m.catOffsets[target.category || 'Other'] ?? 0);
    wfCurve.push(missRatio(pCurve, ty));
    wfCat.push(missRatio(pCat, ty));
    wfResiduals.push(ty - pCat);
    if (isClean) wfCleanCat.push(missRatio(pCat, ty));

    const trY = train.map((p) => Math.log10(p.mcap_usd!));
    const wCurv = fitHuberMulti(train.map((p) => { const lx = Math.log10(p.tvl_usd) - 7.5; return [1, lx, lx * lx]; }), trY);
    wfCurv.push(missRatio(predictDot(wCurv, [1, lxT, lxT * lxT]), ty));

    const wChg = fitHuberMulti(train.map((p) => [1, Math.log10(p.tvl_usd) - 7.5, Math.max(-0.5, Math.min(1, (p.change_7d ?? 0) / 100))]), trY);
    wfChg.push(missRatio(predictDot(wChg, [1, lxT, Math.max(-0.5, Math.min(1, (target.change_7d ?? 0) / 100))]), ty));

    const wAge = fitHuberMulti(train.map((p) => [1, Math.log10(p.tvl_usd) - 7.5, Math.log1p(ageYearsAt(p.listed_at, asOfMs) ?? 1)]), trY);
    wfAge.push(missRatio(predictDot(wAge, [1, lxT, Math.log1p(ageYearsAt(target.listed_at, asOfMs) ?? 1)]), ty));

    const wPl = fitHuberMulti(train.map((p) => [1, Math.log10(p.tvl_usd) - 7.5, (p.slug.length - 12) / 10]), trY);
    wfPl.push(missRatio(predictDot(wPl, [1, lxT, (target.slug.length - 12) / 10]), ty));
  }

  const q25 = quantile(looResiduals, 0.25);
  const q75 = quantile(looResiduals, 0.75);
  const q10 = quantile(looResiduals, 0.10);
  const q90 = quantile(looResiduals, 0.90);

  const cov = (res: number[], lo: number, hi: number) =>
    res.filter((r) => r >= lo && r <= hi).length / Math.max(1, res.length);

  const valueTerms: TermStep[] = [
    { term: 'flat mcap/TVL ratio', metric_a: `×${median(flatLoo).toFixed(2)}`, metric_b: `×${median(wfFlat).toFixed(2)}`, metric_c: '—', state: 'BASELINE' },
    { term: 'log10 TVL (Huber IRLS)', metric_a: `×${median(curveLoo).toFixed(2)}`, metric_b: `×${median(wfCurve).toFixed(2)}`, metric_c: `×${median(cleanCurveLoo).toFixed(2)}`, state: 'KEPT' },
    { term: 'category residual (shrunk)', metric_a: `×${median(catLoo).toFixed(2)}`, metric_b: `×${median(wfCat).toFixed(2)}`, metric_c: `×${median(cleanCatLoo).toFixed(2)}`, state: 'KEPT' },
    { term: 'size-curve curvature', metric_a: `×${median(curvLoo).toFixed(2)}`, metric_b: `×${median(wfCurv).toFixed(2)}`, metric_c: '—', state: 'OUT' },
    { term: '7-day TVL growth', metric_a: `×${median(chgLoo).toFixed(2)}`, metric_b: `×${median(wfChg).toFixed(2)}`, metric_c: '—', state: 'OUT' },
    { term: 'log(1 + protocol age)', metric_a: `×${median(ageLoo).toFixed(2)}`, metric_b: `×${median(wfAge).toFixed(2)}`, metric_c: '—', state: 'OUT' },
    { term: 'placebo: slug length', metric_a: `×${median(placeboLenLoo).toFixed(2)}`, metric_b: `×${median(wfPl).toFixed(2)}`, metric_c: '—', state: 'REJECTED' },
  ];

  // 3. Token Odds Model (Dated non-exchange/bridge/staking peers)
  const oddsCohort = snapshot.protocols
    .filter((p) => p.listed_at !== null && !isCatExcludedForOdds(p))
    .sort((a, b) => a.listed_at!.localeCompare(b.listed_at!) || a.slug.localeCompare(b.slug));
  const oddsN = oddsCohort.length;
  const oddsY = oddsCohort.map((p) => (p.gecko_id !== null || p.symbol !== null ? 1 : 0));
  const oddsTokens = oddsY.reduce((a, b) => a + b, 0);
  const baseRate = oddsTokens / oddsN;
  const baseBrier = baseRate * (1 - baseRate);

  const folds = new Array<number>(oddsN);
  let pi = 0, ni = 0;
  for (let i = 0; i < oddsN; i++) folds[i] = (oddsY[i] ? pi++ : ni++) % 10;

  type OddsFeatKey = 'age' | 'logTvl' | 'chg7d' | 'family' | 'catOdds' | 'yieldCat' | 'chainOdds' | 'placeboLen' | 'placeboHash';

  function evalOddsSpec(keys: OddsFeatKey[]) {
    const buildMatrices = (trIdx: number[], teIdx: number[]) => {
      const trSet = new Set(trIdx);
      const trPos = trIdx.filter((i) => oddsY[i] === 1).length;
      const trBase = trPos / trIdx.length;
      const baseLO = Math.log(Math.max(0.01, trBase) / Math.max(0.01, 1 - trBase));

      const famPos = new Map<string, number>();
      const catCounts = new Map<string, [number, number]>();
      const chCounts = new Map<string, [number, number]>();
      for (const i of trIdx) {
        const p = oddsCohort[i]!;
        if (oddsY[i] === 1) {
          const fk = rootFamilyKey(p.name);
          famPos.set(fk, (famPos.get(fk) ?? 0) + 1);
        }
        const cc = catCounts.get(p.category || 'Other') ?? [0, 0];
        cc[0]++; cc[1] += oddsY[i]!;
        catCounts.set(p.category || 'Other', cc);
        for (const ch of p.chains) {
          const chc = chCounts.get(ch) ?? [0, 0];
          chc[0]++; chc[1] += oddsY[i]!;
          chCounts.set(ch, chc);
        }
      }

      const featRow = (p: SnapshotProtocol, selfIdx: number | null) => {
        const inTr = selfIdx !== null && trSet.has(selfIdx);
        const ySelf = selfIdx !== null ? oddsY[selfIdx]! : 0;
        const row = [1];
        const age = ageYearsAt(p.listed_at, asOfMs) ?? 1.0;
        for (const k of keys) {
          if (k === 'age') row.push(age);
          else if (k === 'logTvl') row.push(Math.log10(p.tvl_usd) - 7.5);
          else if (k === 'chg7d') row.push(Math.max(-0.5, Math.min(1.0, (p.change_7d ?? 0) / 100)));
          else if (k === 'family') {
            const c = famPos.get(rootFamilyKey(p.name)) ?? 0;
            row.push((inTr && ySelf === 1 ? c - 1 : c) > 0 ? 1 : 0);
          } else if (k === 'catOdds') {
            const [c0, p0] = catCounts.get(p.category || 'Other') ?? [0, 0];
            const cnt = inTr ? c0 - 1 : c0;
            const pos = inTr ? p0 - ySelf : p0;
            const rate = (pos + 8 * trBase) / (cnt + 8);
            row.push(Math.log(rate / (1 - rate)) - baseLO);
          } else if (k === 'yieldCat') {
            row.push(/Yield|Curator|Allocator|Basis|Aggregator/i.test(p.category || '') ? 1 : 0);
          } else if (k === 'chainOdds') {
            if (p.chains.length === 0) row.push(0);
            else {
              let sum = 0;
              for (const ch of p.chains) {
                const [c0, p0] = chCounts.get(ch) ?? [0, 0];
                const cnt = inTr ? c0 - 1 : c0;
                const pos = inTr ? p0 - ySelf : p0;
                const rate = (pos + 15 * trBase) / (cnt + 15);
                sum += Math.log(rate / (1 - rate)) - baseLO;
              }
              row.push(sum / p.chains.length);
            }
          } else if (k === 'placeboLen') {
            row.push((p.slug.length - 12) / 10);
          } else if (k === 'placeboHash') {
            row.push(slugHash01(p.slug));
          }
        }
        return row;
      };

      return {
        Xtr: trIdx.map((i) => featRow(oddsCohort[i]!, i)),
        Xte: teIdx.map((i) => featRow(oddsCohort[i]!, i)),
        featRow,
      };
    };

    const cvPreds = new Array<number>(oddsN);
    for (let f = 0; f < 10; f++) {
      const trIdx: number[] = [], teIdx: number[] = [];
      for (let i = 0; i < oddsN; i++) (folds[i] === f ? teIdx : trIdx).push(i);
      const { Xtr, Xte } = buildMatrices(trIdx, teIdx);
      const w = fitLogistic(Xtr, trIdx.map((i) => oddsY[i]!), 2.0);
      teIdx.forEach((origI, k) => { cvPreds[origI] = sigmoid(predictDot(w, Xte[k]!)); });
    }

    const wfStart = Math.floor(oddsN * 0.45);
    const wfPreds: number[] = [], wfYs: number[] = [];
    for (let s = wfStart; s < oddsN; s += 15) {
      const trIdx: number[] = [], teIdx: number[] = [];
      for (let i = 0; i < s; i++) trIdx.push(i);
      for (let i = s; i < Math.min(oddsN, s + 15); i++) teIdx.push(i);
      const { Xtr, Xte } = buildMatrices(trIdx, teIdx);
      const w = fitLogistic(Xtr, trIdx.map((i) => oddsY[i]!), 2.0);
      teIdx.forEach((origI, k) => { wfPreds.push(sigmoid(predictDot(w, Xte[k]!))); wfYs.push(oddsY[origI]!); });
    }

    const allIdx = oddsCohort.map((_, i) => i);
    const { Xtr: Xall, featRow } = buildMatrices(allIdx, allIdx);
    const wall = fitLogistic(Xall, oddsY, 2.0);
    const inPreds = Xall.map((x) => sigmoid(predictDot(wall, x)));
    return {
      inBrier: brierScore(inPreds, oddsY),
      inAuc: rocAuc(inPreds, oddsY),
      cvBrier: brierScore(cvPreds, oddsY),
      cvAuc: rocAuc(cvPreds, oddsY),
      wfBrier: brierScore(wfPreds, wfYs),
      wfAuc: rocAuc(wfPreds, wfYs),
      weights: wall,
      cvPreds,
      featRow,
    };
  }

  const oBase = evalOddsSpec([]);
  const oAge = evalOddsSpec(['age']);
  const oTvl = evalOddsSpec(['age', 'logTvl']);
  const oChg = evalOddsSpec(['age', 'logTvl', 'chg7d']);
  const oFam = evalOddsSpec(['age', 'logTvl', 'chg7d', 'family']);
  const oCat = evalOddsSpec(['age', 'logTvl', 'chg7d', 'family', 'catOdds']);
  const oYld = evalOddsSpec(['age', 'logTvl', 'chg7d', 'family', 'catOdds', 'yieldCat']);
  const oChn = evalOddsSpec(['age', 'logTvl', 'chg7d', 'family', 'catOdds', 'chainOdds']);
  const oPl1 = evalOddsSpec(['age', 'logTvl', 'chg7d', 'family', 'catOdds', 'placeboLen']);
  const oPl2 = evalOddsSpec(['age', 'logTvl', 'chg7d', 'family', 'catOdds', 'placeboHash']);

  const oddsTerms: TermStep[] = [
    { term: 'base rate', metric_a: oBase.cvBrier.toFixed(3), metric_b: oBase.wfBrier.toFixed(3), metric_c: oBase.cvAuc.toFixed(3), state: 'BASELINE' },
    { term: 'years without a token', metric_a: oAge.cvBrier.toFixed(3), metric_b: oAge.wfBrier.toFixed(3), metric_c: oAge.cvAuc.toFixed(3), state: 'KEPT' },
    { term: 'log10 TVL (protocol scale)', metric_a: oTvl.cvBrier.toFixed(3), metric_b: oTvl.wfBrier.toFixed(3), metric_c: oTvl.cvAuc.toFixed(3), state: 'KEPT' },
    { term: '7-day TVL growth (clipped)', metric_a: oChg.cvBrier.toFixed(3), metric_b: oChg.wfBrier.toFixed(3), metric_c: oChg.cvAuc.toFixed(3), state: 'KEPT' },
    { term: 'family already records token', metric_a: oFam.cvBrier.toFixed(3), metric_b: oFam.wfBrier.toFixed(3), metric_c: oFam.cvAuc.toFixed(3), state: 'KEPT' },
    { term: 'category token rate (shrunk)', metric_a: oCat.cvBrier.toFixed(3), metric_b: oCat.wfBrier.toFixed(3), metric_c: oCat.cvAuc.toFixed(3), state: 'KEPT' },
    { term: 'yield-family indicator', metric_a: oYld.cvBrier.toFixed(3), metric_b: oYld.wfBrier.toFixed(3), metric_c: oYld.cvAuc.toFixed(3), state: 'OUT' },
    { term: 'chain token rate', metric_a: oChn.cvBrier.toFixed(3), metric_b: oChn.wfBrier.toFixed(3), metric_c: oChn.cvAuc.toFixed(3), state: 'OUT' },
    { term: 'placebo: slug length', metric_a: oPl1.cvBrier.toFixed(3), metric_b: oPl1.wfBrier.toFixed(3), metric_c: oPl1.cvAuc.toFixed(3), state: 'REJECTED' },
    { term: 'placebo: slug hash', metric_a: oPl2.cvBrier.toFixed(3), metric_b: oPl2.wfBrier.toFixed(3), metric_c: oPl2.cvAuc.toFixed(3), state: 'REJECTED' },
  ];

  // Calibration curve (8 quantile bins of out-of-fold CV predictions)
  const calibSorted = oCat.cvPreds.map((pred, i) => ({ pred, y: oddsY[i]! })).sort((a, b) => a.pred - b.pred);
  const bins = 8;
  const calibration: { bin_pred: number; bin_actual: number; count: number }[] = [];
  for (let b = 0; b < bins; b++) {
    const lo = Math.floor((b * calibSorted.length) / bins);
    const hi = Math.floor(((b + 1) * calibSorted.length) / bins);
    const slice = calibSorted.slice(lo, hi);
    const avgP = slice.reduce((u, v) => u + v.pred, 0) / slice.length;
    const avgY = slice.reduce((u, v) => u + v.y, 0) / slice.length;
    calibration.push({ bin_pred: Number(avgP.toFixed(3)), bin_actual: Number(avgY.toFixed(3)), count: slice.length });
  }

  // Build full-cohort family/cat lookup for scoring the 198 pre-token protocols
  const fullFamSet = new Set<string>();
  const fullCatMap = new Map<string, [number, number]>();
  for (const p of snapshot.protocols) {
    if (p.gecko_id !== null || p.symbol !== null) {
      fullFamSet.add(rootFamilyKey(p.name));
    }
  }
  for (let i = 0; i < oddsN; i++) {
    const p = oddsCohort[i]!;
    const cc = fullCatMap.get(p.category || 'Other') ?? [0, 0];
    cc[0]++; cc[1] += oddsY[i]!;
    fullCatMap.set(p.category || 'Other', cc);
  }
  const fullBaseLO = Math.log(baseRate / (1 - baseRate));

  function scoreProtocol(
    p: SnapshotProtocol,
    valMod: { a: number; b: number; catOffsets: Record<string, number> },
    oddsW: number[],
    cap: number,
  ) {
    const lx = Math.log10(p.tvl_usd);
    const curveBaseUsd = Math.pow(10, valMod.a + valMod.b * lx);
    const catLogOff = valMod.catOffsets[p.category || 'Other'] ?? 0;
    const catMult = Math.pow(10, catLogOff);
    const ifLaunchesRaw = curveBaseUsd * catMult;
    const ifLaunches = Math.min(cap, Math.round(ifLaunchesRaw));

    const age = ageYearsAt(p.listed_at, asOfMs) ?? 1.0;
    const chg = Math.max(-0.5, Math.min(1.0, (p.change_7d ?? 0) / 100));
    const fam = fullFamSet.has(rootFamilyKey(p.name)) ? 1 : 0;
    const [ccnt, cpos] = fullCatMap.get(p.category || 'Other') ?? [0, 0];
    const crate = (cpos + 8 * baseRate) / (ccnt + 8);
    const catLO = Math.log(crate / (1 - crate)) - fullBaseLO;

    const x = [1, age, lx - 7.5, chg, fam, catLO];
    const odds = Math.min(0.97, Math.max(0.03, sigmoid(predictDot(oddsW, x))));
    const implied = Math.max(1, Math.round(ifLaunches * odds));

    return { curveBaseUsd, catMult, ifLaunches, odds, implied, age, chg, fam, catLO };
  }

  // 4. Score all 198 pre-token protocols
  const scored = preToken.map((p) => {
    const s = scoreProtocol(p, valFull, oCat.weights, capUsd);
    const p25 = Math.max(1, Math.round(Math.min(capUsd, s.ifLaunches * Math.pow(10, q25)) * s.odds));
    const p75 = Math.max(p25, Math.round(Math.min(capUsd, s.ifLaunches * Math.pow(10, q75)) * s.odds));
    const p10 = Math.max(1, Math.round(Math.min(capUsd, s.ifLaunches * Math.pow(10, q10)) * s.odds));
    const p90 = Math.max(p75, Math.round(Math.min(capUsd, s.ifLaunches * Math.pow(10, q90)) * s.odds));
    const tier: 'watchlist' | 'off_list' | 'early' = wlSet.has(p.slug)
      ? 'watchlist'
      : p.tvl_usd >= snapshot.floor_usd
      ? 'off_list'
      : 'early';

    const oddsTermsBreakdown = [
      { label: 'intercept (base)', value: 'cohort prior', delta: Number(oCat.weights[0]!.toFixed(3)) },
      { label: 'years without token', value: p.listed_at ? `${s.age.toFixed(2)}y` : 'undated (1.00y)', delta: Number((oCat.weights[1]! * s.age).toFixed(3)) },
      { label: 'log10 TVL', value: `${Math.log10(p.tvl_usd).toFixed(2)}`, delta: Number((oCat.weights[2]! * (Math.log10(p.tvl_usd) - 7.5)).toFixed(3)) },
      { label: '7d TVL growth', value: p.change_7d === null ? 'n/a' : `${p.change_7d >= 0 ? '+' : ''}${p.change_7d.toFixed(1)}%`, delta: Number((oCat.weights[3]! * s.chg).toFixed(3)) },
      { label: 'family has token', value: s.fam ? 'yes' : 'no', delta: Number((oCat.weights[4]! * s.fam).toFixed(3)) },
      { label: `category (${p.category || 'Other'})`, value: `${(s.catLO >= 0 ? '+' : '') + s.catLO.toFixed(2)} lo`, delta: Number((oCat.weights[5]! * s.catLO).toFixed(3)) },
    ];

    const { econ, steps } = buildFarmDetails(p, s.implied, s.odds);

    // Nearest peers by category + log10(TVL)
    const lpTvl = Math.log10(p.tvl_usd);
    const peers = snapshot.protocols
      .filter((q) => q.slug !== p.slug && !asideReasonFor(q))
      .map((q) => {
        const dTvl = Math.abs(Math.log10(q.tvl_usd) - lpTvl);
        const dCat = q.category === p.category ? 0 : 1.5;
        const pricedBonus = q.mcap_usd ? -0.3 : 0;
        return { q, dist: dTvl + dCat + pricedBonus };
      })
      .sort((a, b) => a.dist - b.dist || a.q.slug.localeCompare(b.q.slug))
      .slice(0, 6)
      .map(({ q }) => ({
        slug: q.slug,
        name: q.name,
        category: q.category || 'Other',
        tvl_usd: q.tvl_usd,
        mcap_usd: q.mcap_usd,
        has_token: q.gecko_id !== null || q.symbol !== null,
      }));

    return {
      slug: p.slug,
      name: p.name,
      category: p.category || 'Other',
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      age_years: s.age,
      tier,
      rank: 0,
      boot_rank_low: 1,
      boot_rank_high: preToken.length,
      if_launches_usd: s.ifLaunches,
      curve_base_usd: Math.round(s.curveBaseUsd),
      cat_multiplier: Number(s.catMult.toFixed(3)),
      odds: Number(s.odds.toFixed(4)),
      implied_value_usd: s.implied,
      implied_p25_usd: p25,
      implied_p75_usd: p75,
      implied_p10_usd: p10,
      implied_p90_usd: p90,
      odds_terms: oddsTermsBreakdown,
      nearest_peers: peers,
      farm: econ,
      farm_steps: steps,
    } satisfies RankedProtocol;
  });

  // Sort strictly descending by implied_value_usd, tiebreak TVL desc then slug asc
  scored.sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug));
  scored.forEach((row, idx) => { row.rank = idx + 1; });

  // 5. Deterministic 120-refit bootstrap for 90% rank confidence intervals
  const rng = makeRng(20261114);
  const bootRanks: number[][] = scored.map(() => []);
  const nBoot = 120;
  const fullXAll = oddsCohort.map((p) => oCat.featRow(p, oddsCohort.indexOf(p)));
  for (let b = 0; b < nBoot; b++) {
    const vSample: SnapshotProtocol[] = [];
    for (let i = 0; i < pricedCompsAll.length; i++) {
      vSample.push(pricedCompsAll[Math.floor(rng() * pricedCompsAll.length)]!);
    }
    const vMod = fitValueModel(vSample);
    const vCap = Math.round(quantile(vSample.map((p) => p.mcap_usd!), capPctl) || capUsd);

    const oX: number[][] = [];
    const oY: number[] = [];
    for (let i = 0; i < oddsN; i++) {
      const k = Math.floor(rng() * oddsN);
      oX.push(fullXAll[k]!);
      oY.push(oddsY[k]!);
    }
    const oW = fitLogistic(oX, oY, 2.0, 20);
    const vals = scored.map((r, idx) => {
      const proto = preToken.find((p) => p.slug === r.slug)!;
      const sc = scoreProtocol(proto, vMod, oW, vCap);
      return { idx, v: sc.implied };
    });
    vals.sort((a, b) => b.v - a.v);
    vals.forEach((item, rk) => { bootRanks[item.idx]!.push(rk + 1); });
  }
  scored.forEach((row, idx) => {
    const br = bootRanks[idx]!;
    row.boot_rank_low = Math.max(1, Math.round(quantile(br, 0.05)));
    row.boot_rank_high = Math.min(scored.length, Math.round(quantile(br, 0.95)));
  });

  const board: BoardRow[] = scored.map((r) => ({
    slug: r.slug,
    name: r.name,
    rank: r.rank,
    implied_value_usd: r.implied_value_usd,
    farm_steps: r.farm_steps,
  }));

  const rankBySlug = new Map(scored.map((r) => [r.slug, r]));
  const ledger: LedgerEntry[] = snapshot.protocols.map((p) => {
    const r = rankBySlug.get(p.slug);
    const aside = asideReasonFor(p);
    const hasTok = p.gecko_id !== null || p.symbol !== null;
    let bucket: LedgerEntry['bucket'];
    if (r) bucket = r.tier;
    else if (hasTok) bucket = p.mcap_usd && p.mcap_usd > 0 ? 'priced_comp' : 'live_unpriced';
    else bucket = 'aside';
    return {
      slug: p.slug,
      name: p.name,
      category: p.category || 'Other',
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      listed_at: p.listed_at,
      change_7d: p.change_7d,
      gecko_id: p.gecko_id,
      symbol: p.symbol,
      bucket,
      aside_reason: aside,
      rank: r ? r.rank : null,
      implied_value_usd: r ? r.implied_value_usd : null,
    };
  });

  const checksum = createHash('sha256')
    .update(JSON.stringify(board))
    .digest('hex')
    .slice(0, 8);

  const wlCount = scored.filter((r) => r.tier === 'watchlist').length;
  const offCount = scored.filter((r) => r.tier === 'off_list').length;
  const earlyCount = scored.filter((r) => r.tier === 'early').length;
  const farmCount = scored.filter((r) => r.farm.verdict === 'FARM').length;
  const marginalCount = scored.filter((r) => r.farm.verdict === 'MARGINAL').length;
  const skipCount = scored.filter((r) => r.farm.verdict === 'SKIP').length;
  const totalImplied = scored.reduce((u, r) => u + r.implied_value_usd, 0);

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    total_protocols: snapshot.protocols.length,
    ranked_count: scored.length,
    watchlist_count: wlCount,
    off_list_count: offCount,
    early_count: earlyCount,
    priced_comp_count: pricedCompsAll.length,
    all_priced_count: allPricedCount,
    clean_comp_count: cleanComps.length,
    live_unpriced_count: liveUnpricedCount,
    live_count: allPricedCount + liveUnpricedCount,
    aside_count: asideBreakdown.bridge + asideBreakdown.staking + asideBreakdown.cex + asideBreakdown.version_wrap,
    aside_breakdown: asideBreakdown,
    board_checksum: checksum,
    total_implied_usd: totalImplied,
    value_model: {
      alpha: Number(valFull.a.toFixed(4)),
      beta: Number(valFull.b.toFixed(4)),
      cap_usd: capUsd,
      cap_pctl: capPctl,
      cat_prior: CAT_PRIOR,
      loo_miss_clean: Number(median(cleanCatLoo).toFixed(2)),
      wf_miss_clean: Number(median(wfCleanCat).toFixed(2)),
      loo_miss_all: Number(median(catLoo).toFixed(2)),
      wf_miss_all: Number(median(wfCat).toFixed(2)),
      flat_loo_miss: Number(median(flatLoo).toFixed(2)),
      band_p25_p75_cov_loo: Number(cov(looResiduals, q25, q75).toFixed(2)),
      band_p10_p90_cov_loo: Number(cov(looResiduals, q10, q90).toFixed(2)),
      band_p25_p75_cov_wf: Number(cov(wfResiduals, q25, q75).toFixed(2)),
      band_p10_p90_cov_wf: Number(cov(wfResiduals, q10, q90).toFixed(2)),
      terms: valueTerms,
      comps: pricedCompsAll.map((p, idx) => ({
        slug: p.slug,
        name: p.name,
        category: p.category || 'Other',
        tvl_usd: p.tvl_usd,
        mcap_usd: p.mcap_usd!,
        clean: cleanFlags[idx]!,
      })),
      cat_offsets: valFull.catOffsets,
    },
    odds_model: {
      cohort_size: oddsN,
      cohort_tokens: oddsTokens,
      base_rate: Number(baseRate.toFixed(3)),
      base_brier: Number(baseBrier.toFixed(3)),
      in_brier: Number(oCat.inBrier.toFixed(3)),
      in_auc: Number(oCat.inAuc.toFixed(3)),
      cv_brier: Number(oCat.cvBrier.toFixed(3)),
      cv_auc: Number(oCat.cvAuc.toFixed(3)),
      wf_brier: Number(oCat.wfBrier.toFixed(3)),
      wf_auc: Number(oCat.wfAuc.toFixed(3)),
      weights: oCat.weights.map((w) => Number(w.toFixed(4))),
      terms: oddsTerms,
      calibration,
    },
    farm_summary: {
      position_usd: 15000,
      horizon_weeks: 12,
      drop_share: 0.10,
      carry_rate: 0.0525,
      wage_bar_hr: 50,
      farm_count: farmCount,
      marginal_count: marginalCount,
      skip_count: skipCount,
    },
    rows: scored,
    ledger,
  };

  return { board, radar };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (!Array.isArray(board) || board.length < 100 || board.length > 4000) {
    return 'board rows must be 100..4000';
  }
  const bySlug = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  let prevVal = Infinity;
  for (let i = 0; i < board.length; i++) {
    const r = board[i]!;
    if (!bySlug.has(r.slug)) return `unknown slug ${r.slug}`;
    if (seen.has(r.slug)) return `duplicate slug ${r.slug}`;
    seen.add(r.slug);
    if (r.rank !== i + 1) return `bad rank at ${i}: ${r.rank}`;
    if (!Number.isInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `bad value at ${r.slug}`;
    if (r.implied_value_usd > prevVal) return `value rises at rank ${r.rank}`;
    prevVal = r.implied_value_usd;
    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) {
      return `bad farm_steps count at ${r.slug}`;
    }
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `bad step length at ${r.slug}`;
    }
  }
  for (const w of snapshot.watchlist) {
    if (!seen.has(w)) return `missing watchlist slug ${w}`;
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR_DATA = ${JSON.stringify(radar)};\n`;
}
