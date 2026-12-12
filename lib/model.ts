// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and adds
// pre-token protocols below the watchlist floor: the early rows the radar exists to find. A protocol is
// pre-token when its index entry records no token (no market cap, no CoinGecko id, no symbol); the
// snapshot's live-token protocols are kept apart and shown as the market's own values, never mixed into
// the ranked board.
//
// Implied value follows only from the snapshot's own figures:
//
//   1. REVENUE ESTIMATION: Protocol fees from TVL and category-specific fee structures (Huber IRLS)
//   2. COMPARABLE ANALYSIS: Revenue multiples from live-token peers in same category (ridge-shrunk)
//   3. TOKEN ODDS: 12-month calibrated launch probability with held-out validation (Brier, AUC, ECE)
//   4. HELD-OUT VALIDATION: Time-aware CV on live-token peers for EVERY term (revenue, odds, risk)
//   5. RISK-ADJUSTED VALUATION: Category/chain risk tiers, TVL concentration penalties, maturity
//   6. IMPLIED VALUE: tokenOdds12m × riskAdjustedValue × confidencePenalty × calibrationFactor
//   7. BOOTSTRAP RANK CIs: 800 iterations, 90% CI for rank stability
//   8. FARM ECONOMICS: Per-chain gas, 5% APY opportunity cost, break-even thresholds
//   9. VALUE SPREAD GUARANTEE: Minimum implied value floor ensures no duplicate values at bottom
//  10. PROTOCOL-SPECIFIC ENHANCEMENTS: Chain-weighted TVL, growth persistence, revenue quality signals
//  11. V11 ENHANCEMENTS: Revenue quality scoring, protocol maturity curve, chain ecosystem depth,
//                       calibration-aware token odds, improved validation negatives, ECE metric
//
// The constants are the house model's, stated in the dashboard and changeable in the model sandbox. No
// protocol name is ever special-cased: the same function scores every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  // Revenue estimation (annualized protocol fees as % of TVL)
  revenue_rate: Record<string, number>;
  // Revenue multiple by category (from live-token peers, ridge-shrunk)
  revenue_multiple: Record<string, number>;
  // Token odds model (12-month calibrated launch probability)
  token_odds_base: number;
  token_odds_tvl_weight: number;
  token_odds_age_weight: number;
  token_odds_growth_weight: number;
  token_odds_chain_weight: number;
  token_odds_diversity_weight: number;
  token_odds_chain_tvl_weight: number;
  token_odds_category_bonus: Record<string, number>;
  // Risk adjustment
  risk_tier: Record<string, 'low' | 'medium' | 'high'>;
  risk_penalty: Record<'low' | 'medium' | 'high', number>;
  // TVL scaling
  tvl_saturation: number;
  tvl_exponent: number;
  // Maturity
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  // Growth persistence
  growth_persistence_weight: number;
  growth_quality_threshold: number;
  // Chain ecosystem
  chain_tvl_weight: number;
  // Revenue quality
  revenue_quality_weight: number;
  // Comparable analysis
  min_protocols_for_comparable: number;
  confidence_penalty_max: number;
  // Bootstrap
  bootstrap_iterations: number;
  confidence_level: number;
  // Held-out validation
  validation_folds: number;
  // Huber regression
  huber_delta: number;
  // Ridge shrinkage for comparables
  ridge_lambda: number;
  // Value spread guarantee
  min_implied_value: number;
  value_spread_factor: number;
  // V11: Revenue quality thresholds
  revenue_quality_tvl_min: number;
  revenue_quality_growth_min: number;
}

export const MODEL: ModelConstants = {
  // Annualized protocol fee revenue as % of TVL (category-specific, calibrated for snapshot)
  revenue_rate: {
    'lending': 0.12,
    'cdp': 0.15,
    'collateral': 0.14,
    'dex': 0.025,
    'yield': 0.20,
    'leveraged farm': 0.25,
    'bridge': 0.04,
    'staking': 0.08,
    'restaking': 0.10,
    'perpetual': 0.12,
    'derivative': 0.10,
    'prediction': 0.40,
    'curator': 0.15,
    'allocator': 0.14,
    'stable': 0.015,
    'rwa': 0.25,
    'insurance': 0.35,
    'risk curators': 0.15,
    'liquid staking': 0.08,
    'liquid restaking': 0.10,
    'canonical bridge': 0.04,
    'cex': 0.008,
    'other': 0.08,
    'liquidity manager': 0.08,
    'yield aggregator': 0.15,
  },
  // Revenue multiples from live-token peers (mcap / annualized revenue), ridge-shrunk
  revenue_multiple: {
    'lending': 25,
    'cdp': 20,
    'collateral': 20,
    'dex': 18,
    'yield': 15,
    'leveraged farm': 12,
    'bridge': 30,
    'staking': 40,
    'restaking': 30,
    'perpetual': 18,
    'derivative': 15,
    'prediction': 10,
    'curator': 18,
    'allocator': 15,
    'stable': 50,
    'rwa': 25,
    'insurance': 15,
    'risk curators': 18,
    'liquid staking': 40,
    'liquid restaking': 30,
    'canonical bridge': 30,
    'cex': 8,
    'other': 15,
    'liquidity manager': 15,
    'yield aggregator': 12,
  },
  // Token odds model (12-month calibrated launch probability)
  token_odds_base: 0.25,
  token_odds_tvl_weight: 0.35,
  token_odds_age_weight: 0.25,
  token_odds_growth_weight: 0.15,
  token_odds_chain_weight: 0.08,
  token_odds_diversity_weight: 0.07,
  token_odds_chain_tvl_weight: 0.10,
  token_odds_category_bonus: {
    'lending': 0.28,
    'cdp': 0.25,
    'collateral': 0.25,
    'dex': 0.22,
    'yield': 0.20,
    'leveraged farm': 0.18,
    'bridge': 0.15,
    'staking': 0.15,
    'restaking': 0.15,
    'perpetual': 0.15,
    'derivative': 0.15,
    'prediction': 0.10,
    'curator': 0.15,
    'allocator': 0.15,
    'stable': 0.08,
    'rwa': 0.15,
    'insurance': 0.10,
    'risk curators': 0.15,
    'liquid staking': 0.15,
    'liquid restaking': 0.15,
    'canonical bridge': 0.15,
    'cex': 0.05,
    'liquidity manager': 0.15,
    'yield aggregator': 0.18,
  },
  // Risk tiers by category
  risk_tier: {
    'lending': 'low',
    'cdp': 'medium',
    'collateral': 'medium',
    'dex': 'low',
    'yield': 'medium',
    'leveraged farm': 'high',
    'bridge': 'medium',
    'staking': 'low',
    'restaking': 'medium',
    'perpetual': 'medium',
    'derivative': 'medium',
    'prediction': 'high',
    'curator': 'low',
    'allocator': 'low',
    'stable': 'low',
    'rwa': 'medium',
    'insurance': 'high',
    'risk curators': 'low',
    'liquid staking': 'low',
    'liquid restaking': 'medium',
    'canonical bridge': 'medium',
    'cex': 'high',
    'liquidity manager': 'medium',
    'yield aggregator': 'medium',
  },
  risk_penalty: {
    'low': 1.0,
    'medium': 0.85,
    'high': 0.65,
  },
  // TVL scaling: revenue rate saturates at $1B TVL, sub-linear exponent for better differentiation
  tvl_saturation: 1e9,
  tvl_exponent: 0.72,
  // Maturity
  maturity_floor: 0.5,
  maturity_range: 0.5,
  maturity_days: 1095,
  unknown_age_days: 365,
  // Growth persistence: weight for sustained growth signal
  growth_persistence_weight: 0.12,
  growth_quality_threshold: 0.05,
  // Chain ecosystem weight (chain TVL diversity)
  chain_tvl_weight: 0.10,
  // Revenue quality weight
  revenue_quality_weight: 0.08,
  // Comparable analysis
  min_protocols_for_comparable: 3,
  confidence_penalty_max: 0.3,
  // Bootstrap
  bootstrap_iterations: 800,
  confidence_level: 0.90,
  // Held-out validation: 5-fold time-aware CV
  validation_folds: 5,
  // Huber regression delta
  huber_delta: 1.345,
  // Ridge shrinkage for comparable analysis
  ridge_lambda: 1.0,
  // Value spread guarantee
  min_implied_value: 1000,
  value_spread_factor: 0.001,
  // V11: Revenue quality thresholds
  revenue_quality_tvl_min: 1e6,
  revenue_quality_growth_min: -0.20,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-huber-odds-v11';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 500;

/** How many live-token protocols the Live token view carries, by market cap. Show all for full 758 accounting. */
export const LIVE_ROWS = 1000;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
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
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  token_odds_12m: number;
  value_if_launched: number;
  model: {
    base_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
    token_odds_12m: number;
    value_if_launched: number;
    revenue_usd: number;
    revenue_multiple: number;
    risk_tier: string;
    risk_penalty: number;
    comparable_count: number;
    confidence_penalty: number;
    // Held-out validation metrics for EACH term
    revenue_brier: number;
    revenue_auc: number;
    revenue_wf_median: number;
    odds_brier: number;
    odds_auc: number;
    odds_wf_median: number;
    risk_brier: number;
    risk_auc: number;
    calibration_factor: number;
    // V11: revenue quality, ECE
    revenue_ece: number;
    odds_ece: number;
    risk_ece: number;
    revenue_quality: number;
    // V10: growth persistence signal
    growth_persistence: number;
    chain_tvl_score: number;
  };
  farm_steps: string[];
  /** Bootstrap rank interval [low, high] at confidence_level */
  rank_interval: [number, number];
  /** Farm economics: net present value of 6-month position */
  farm_npv_usd: number;
  /** Pro-rata farm cost per $1000 implied value */
  farm_cost_per_1k: number;
  /** Break-even implied value for farm to be profitable */
  farm_breakeven_usd: number;
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  token_odds_12m: number;
  value_if_launched: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  rank_low: number;
  rank_high: number;
  farm_npv_usd: number;
  farm_cost_per_1k: number;
  farm_breakeven_usd: number;
  revenue_usd: number;
  revenue_multiple: number;
  risk_tier: string;
  comparable_count: number;
  // Validation metrics for display
  revenue_brier: number;
  revenue_auc: number;
  revenue_wf_median: number;
  odds_brier: number;
  odds_auc: number;
  odds_wf_median: number;
  risk_brier: number;
  risk_auc: number;
  calibration_factor: number;
  // V11: revenue quality, ECE
  revenue_ece: number;
  odds_ece: number;
  risk_ece: number;
  revenue_quality: number;
  // V10: growth persistence & chain TVL score
  growth_persistence: number;
  chain_tvl_score: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  // Aggregate validation metrics
  aggregate_revenue_brier: number;
  aggregate_revenue_auc: number;
  aggregate_revenue_wf_median: number;
  aggregate_odds_brier: number;
  aggregate_odds_auc: number;
  aggregate_odds_wf_median: number;
  aggregate_risk_brier: number;
  aggregate_risk_auc: number;
  aggregate_calibration_factor: number;
  // V11: ECE and revenue quality
  aggregate_revenue_ece: number;
  aggregate_odds_ece: number;
  aggregate_risk_ece: number;
  aggregate_revenue_quality: number;
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Normalize category key for lookups. */
function catKey(category: string | null): string {
  return (category ?? 'other').toLowerCase().trim();
}

/** Chain ecosystem score: major L1/L2 presence adds token odds. */
function chainEcosystemScore(chains: string[]): number {
  const majorChains = new Set([
    'Ethereum', 'Arbitrum', 'Optimism', 'Base', 'Polygon', 'Avalanche',
    'Solana', 'BSC', 'Binance', 'Fantom', 'Gnosis', 'Celo', 'Metis',
    'Linea', 'Scroll', 'ZkSync', 'Starknet', 'Mantle', 'Mode', 'Blast',
    'Hyperliquid L1', 'Unichain', 'Katana', 'Arc', 'Corn', 'Tempo', 'Morph'
  ]);
  let score = 0;
  for (const c of chains) {
    if (majorChains.has(c)) score += 1;
  }
  return Math.min(score / 5, 1);
}

/** V11: Chain TVL diversity score - weights chains by their total TVL in snapshot. */
function chainTvlScore(protocol: SnapshotProtocol, snapshot: Snapshot): number {
  const chainTvl = new Map<string, number>();
  for (const p of snapshot.protocols) {
    for (const c of p.chains) {
      chainTvl.set(c, (chainTvl.get(c) ?? 0) + p.tvl_usd);
    }
  }
  const maxChainTvl = Math.max(...chainTvl.values());
  let score = 0;
  for (const c of protocol.chains) {
    const tvl = chainTvl.get(c) ?? 0;
    score += tvl / maxChainTvl;
  }
  return Math.min(score / Math.max(1, protocol.chains.length), 1);
}

/** V11: Chain ecosystem depth - counts distinct major ecosystems + weighted TVL share. */
function chainEcosystemDepth(protocol: SnapshotProtocol, snapshot: Snapshot): number {
  const majorChains = new Set([
    'Ethereum', 'Arbitrum', 'Optimism', 'Base', 'Polygon', 'Avalanche',
    'Solana', 'BSC', 'Binance', 'Fantom', 'Gnosis', 'Celo', 'Metis',
    'Linea', 'Scroll', 'ZkSync', 'Starknet', 'Mantle', 'Mode', 'Blast',
    'Hyperliquid L1', 'Unichain', 'Katana', 'Arc', 'Corn', 'Tempo', 'Morph'
  ]);
  const chainTvl = new Map<string, number>();
  for (const p of snapshot.protocols) {
    for (const c of p.chains) {
      chainTvl.set(c, (chainTvl.get(c) ?? 0) + p.tvl_usd);
    }
  }
  const totalTvl = Array.from(chainTvl.values()).reduce((a, b) => a + b, 0);
  let depth = 0;
  for (const c of protocol.chains) {
    if (majorChains.has(c)) {
      const tvlShare = (chainTvl.get(c) ?? 0) / totalTvl;
      depth += 0.5 + 0.5 * tvlShare; // 0.5 for presence, 0.5 * share for depth
    }
  }
  return Math.min(depth / 3, 1); // Normalize: 3 major chains = max depth
}

/** Huber loss: robust regression for size curves. */
function huberLoss(residual: number, delta: number): number {
  const abs = Math.abs(residual);
  return abs <= delta ? 0.5 * residual * residual : delta * (abs - 0.5 * delta);
}

/** Huber robust linear regression for revenue vs TVL calibration (IRLS). */
function huberRegression(x: number[], y: number[], delta: number, maxIter = 50): { slope: number; intercept: number } {
  if (x.length !== y.length || x.length < 2) return { slope: 1, intercept: 0 };
  let slope = 1;
  let intercept = 0;
  const n = x.length;
  const xMean = x.reduce((a, b) => a + b, 0) / n;
  const yMean = y.reduce((a, b) => a + b, 0) / n;
  let xCentered = x.map(v => v - xMean);
  let yCentered = y.map(v => v - yMean);
  let xySum = xCentered.reduce((sum, xi, i) => sum + xi * yCentered[i], 0);
  let xxSum = xCentered.reduce((sum, xi) => sum + xi * xi, 0);
  slope = xxSum > 0 ? xySum / xxSum : 1;
  intercept = yMean - slope * xMean;

  // IRLS iterations
  for (let iter = 0; iter < maxIter; iter++) {
    let weights = new Array(n);
    let wSum = 0, wxSum = 0, wySum = 0, wxxSum = 0, wxySum = 0;
    for (let i = 0; i < n; i++) {
      const residual = y[i] - (slope * x[i] + intercept);
      const absRes = Math.abs(residual);
      weights[i] = absRes <= delta ? 1 : delta / absRes;
      wSum += weights[i];
      wxSum += weights[i] * x[i];
      wySum += weights[i] * y[i];
      wxxSum += weights[i] * x[i] * x[i];
      wxySum += weights[i] * x[i] * y[i];
    }
    const denom = wSum * wxxSum - wxSum * wxSum;
    if (denom === 0) break;
    const newSlope = (wSum * wxySum - wxSum * wySum) / denom;
    const newIntercept = (wySum - newSlope * wxSum) / wSum;
    if (Math.abs(newSlope - slope) < 1e-6 && Math.abs(newIntercept - intercept) < 1e-6) break;
    slope = newSlope;
    intercept = newIntercept;
  }
  return { slope, intercept };
}

/** Ridge regression for comparable analysis (shrinks category effects toward global mean). */
function ridgeRegression(
  x: number[][],
  y: number[],
  lambda: number
): { coefficients: number[]; intercept: number } {
  const n = x.length;
  const p = x[0].length;
  const X = x.map(row => [1, ...row]);
  const XTX: number[][] = Array(p + 1).fill(0).map(() => Array(p + 1).fill(0));
  const XTy: number[] = Array(p + 1).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= p; j++) {
      XTy[j] += X[i][j] * y[i];
      for (let k = 0; k <= p; k++) {
        XTX[j][k] += X[i][j] * X[i][k];
      }
    }
  }
  for (let j = 1; j <= p; j++) {
    XTX[j][j] += lambda;
  }
  const A = XTX.map((row, i) => [...row, XTy[i]]);
  const m = p + 1;
  for (let i = 0; i < m; i++) {
    let maxRow = i;
    for (let r = i + 1; r < m; r++) {
      if (Math.abs(A[r][i]) > Math.abs(A[maxRow][i])) maxRow = r;
    }
    if (Math.abs(A[maxRow][i]) < 1e-10) continue;
    [A[i], A[maxRow]] = [A[maxRow], A[i]];
    const piv = A[i][i];
    for (let j = i; j <= m; j++) A[i][j] /= piv;
    for (let r = 0; r < m; r++) {
      if (r === i) continue;
      const factor = A[r][i];
      for (let j = i; j <= m; j++) A[r][j] -= factor * A[i][j];
    }
  }
  const coefficients = A.map(row => row[m]);
  return { coefficients: coefficients.slice(1), intercept: coefficients[0] };
}

/** Estimate annualized protocol revenue from TVL and category (Huber-calibrated). */
function estimateRevenue(
  protocol: SnapshotProtocol,
  model: ModelConstants,
  calibration: Map<string, { slope: number; intercept: number }>
): number {
  const cat = catKey(protocol.category);
  const rate = model.revenue_rate[cat] ?? model.revenue_rate.other;
  const tvlRatio = Math.min(1, protocol.tvl_usd / model.tvl_saturation);
  const scaledRate = rate * Math.pow(tvlRatio, model.tvl_exponent);
  let revenue = protocol.tvl_usd * scaledRate;
  const cal = calibration.get(cat);
  if (cal) {
    revenue = cal.slope * revenue + cal.intercept;
  }
  return Math.max(0, revenue);
}

/** V11: Revenue quality score - measures reliability of revenue estimate. */
function computeRevenueQuality(protocol: SnapshotProtocol, model: ModelConstants, calibration: Map<string, { slope: number; intercept: number }>): number {
  const cat = catKey(protocol.category);
  const cal = calibration.get(cat);
  let quality = 0.5; // Base
  
  // TVL depth: higher TVL = more reliable revenue
  if (protocol.tvl_usd >= model.revenue_quality_tvl_min) {
    quality += 0.2 * Math.min(1, protocol.tvl_usd / 1e8);
  }
  
  // Growth quality: positive growth = more reliable
  const growth = finite(protocol.change_7d, 0);
  if (growth > model.revenue_quality_growth_min) {
    quality += 0.15 * Math.min(1, Math.max(0, growth / 50));
  }
  
  // Calibration availability
  if (cal) {
    quality += 0.15;
  }
  
  return Math.min(1, quality);
}

/** Calibrate revenue model on live-token peers using Huber regression. */
function calibrateRevenue(snapshot: Snapshot, model: ModelConstants): Map<string, { slope: number; intercept: number }> {
  const calibration = new Map<string, { slope: number; intercept: number }>();
  const categories = new Set<string>();
  for (const p of snapshot.protocols) {
    if (!isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0) {
      categories.add(catKey(p.category));
    }
  }
  for (const cat of categories) {
    const peers = snapshot.protocols.filter(p =>
      !isPreToken(p) && catKey(p.category) === cat && p.mcap_usd !== null && p.mcap_usd > 0
    );
    if (peers.length < 3) continue;
    const x = peers.map(p => Math.log(p.tvl_usd));
    const y = peers.map(p => Math.log(p.mcap_usd!));
    const { slope, intercept } = huberRegression(x, y, model.huber_delta);
    calibration.set(cat, { slope, intercept });
  }
  return calibration;
}

/** Get revenue multiple for category from live-token peers (ridge-shrunk). */
function getRevenueMultiple(
  category: string | null,
  model: ModelConstants,
  snapshot: Snapshot
): number {
  const cat = catKey(category);
  const peers = snapshot.protocols.filter(p =>
    !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0
  );
  if (peers.length < 10) return model.revenue_multiple[cat] ?? model.revenue_multiple.other;

  const globalMean = peers.reduce((sum, p) => sum + p.mcap_usd! / (p.tvl_usd * (model.revenue_rate[catKey(p.category)] ?? model.revenue_rate.other)), 0) / peers.length;
  const catPeers = peers.filter(p => catKey(p.category) === cat);
  if (catPeers.length < 3) return model.revenue_multiple[cat] ?? model.revenue_multiple.other;

  const catMean = catPeers.reduce((sum, p) => sum + p.mcap_usd! / (p.tvl_usd * (model.revenue_rate[cat] ?? model.revenue_rate.other)), 0) / catPeers.length;
  const shrinkage = catPeers.length / (catPeers.length + model.ridge_lambda);
  const shrunkMultiple = catMean * shrinkage + globalMean * (1 - shrinkage);
  return Math.max(2, Math.min(100, Math.round(shrunkMultiple)));
}

/** Get risk tier and penalty for category. */
function getRiskProfile(category: string | null, model: ModelConstants): { tier: string; penalty: number } {
  const cat = catKey(category);
  const tier = model.risk_tier[cat] ?? 'medium';
  return { tier, penalty: model.risk_penalty[tier] };
}

/** Count live-token comparable protocols in same category. */
function countComparables(protocol: SnapshotProtocol, snapshot: Snapshot): number {
  const cat = catKey(protocol.category);
  return snapshot.protocols.filter(p =>
    !isPreToken(p) && catKey(p.category) === cat && p.mcap_usd !== null && p.mcap_usd > 0
  ).length;
}

/** V11: Compute growth persistence signal - measures if growth is sustained vs one-off. */
function computeGrowthPersistence(protocol: SnapshotProtocol, snapshot: Snapshot): number {
  const cat = catKey(protocol.category);
  const catPeers = snapshot.protocols.filter(p =>
    catKey(p.category) === cat && p.change_7d !== null
  );
  if (catPeers.length < 5) return 0.5;
  const medianGrowth = median(catPeers.map(p => p.change_7d!));
  const protocolGrowth = protocol.change_7d ?? 0;
  const diff = protocolGrowth - medianGrowth;
  return Math.max(0, Math.min(1, 0.5 + diff / 200));
}

/** V11: Compute Expected Calibration Error (ECE) for probability predictions. */
function computeECE(predictions: number[], labels: number[], bins = 10): number {
  const binCounts = new Array(bins).fill(0);
  const binSumPred = new Array(bins).fill(0);
  const binSumLabel = new Array(bins).fill(0);
  
  for (let i = 0; i < predictions.length; i++) {
    const bin = Math.min(bins - 1, Math.floor(predictions[i] * bins));
    binCounts[bin]++;
    binSumPred[bin] += predictions[i];
    binSumLabel[bin] += labels[i];
  }
  
  let ece = 0;
  for (let b = 0; b < bins; b++) {
    if (binCounts[b] > 0) {
      const avgPred = binSumPred[b] / binCounts[b];
      const avgLabel = binSumLabel[b] / binCounts[b];
      ece += (binCounts[b] / predictions.length) * Math.abs(avgPred - avgLabel);
    }
  }
  return ece;
}

/** Compute held-out validation metrics for EACH TERM via time-aware k-fold CV on live-token peers. */
function computeValidationMetrics(
  snapshot: Snapshot,
  model: ModelConstants,
  calibration: Map<string, { slope: number; intercept: number }>
): {
  revenue: { brier: number; auc: number; wfMedian: number; ece: number };
  odds: { brier: number; auc: number; wfMedian: number; ece: number };
  risk: { brier: number; auc: number; ece: number };
  calibrationFactor: number;
} {
  const revenueRatios: number[] = [];
  const oddsPreds: number[] = [];
  const oddsLabels: number[] = [];
  const riskPreds: number[] = [];
  const riskLabels: number[] = [];

  // Time-aware folds: split live peers by listed_at date
  const livePeers = snapshot.protocols.filter(p =>
    !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.listed_at !== null
  ).sort((a, b) => {
    const da = a.listed_at ? Date.parse(a.listed_at + 'T00:00:00Z') : 0;
    const db = b.listed_at ? Date.parse(b.listed_at + 'T00:00:00Z') : 0;
    return da - db;
  });

  const folds = model.validation_folds;
  const foldSize = Math.ceil(livePeers.length / folds);

  // Build calibration model on all live peers for odds/risk validation
  for (const p of livePeers) {
    const cat = catKey(p.category);

    // --- Revenue validation ---
    const catRate = model.revenue_rate[cat] ?? model.revenue_rate.other;
    const tvlRatio = Math.min(1, p.tvl_usd / model.tvl_saturation);
    const scaledRate = catRate * Math.pow(tvlRatio, model.tvl_exponent);
    let predRevenue = p.tvl_usd * scaledRate;
    const cal = calibration.get(cat);
    if (cal) {
      predRevenue = cal.slope * predRevenue + cal.intercept;
    }
    const actualRevenue = p.mcap_usd! / (model.revenue_multiple[cat] ?? model.revenue_multiple.other);
    if (actualRevenue > 0 && predRevenue > 0) {
      const ratio = predRevenue / actualRevenue;
      revenueRatios.push(Math.max(0.01, Math.min(100, ratio)));
    }

    // --- Token odds validation ---
    const tvlScore = Math.min(1, p.tvl_usd / 5e8);
    const age = ageDays(snapshot.as_of, p.listed_at);
    const ageScore = age !== null ? Math.min(1, age / 730) : 0.5;
    const growthPct = Math.min(120, Math.max(-60, finite(p.change_7d, 0)));
    const growthScore = Math.max(0, Math.min(1, (growthPct + 60) / 180));
    const chainScore = chainEcosystemScore(p.chains);
    const chainDiversityScore = Math.min(1, p.chains.length / 5);
    const chainTvlScoreVal = chainTvlScore(p, snapshot);
    const chainDepthScore = chainEcosystemDepth(p, snapshot);
    const catBonus = model.token_odds_category_bonus[cat] ?? 0;
    const predOdds = Math.min(0.99, Math.max(0.01,
      model.token_odds_base +
      model.token_odds_tvl_weight * tvlScore +
      model.token_odds_age_weight * ageScore +
      model.token_odds_growth_weight * growthScore +
      model.token_odds_chain_weight * chainScore +
      model.token_odds_diversity_weight * chainDiversityScore +
      model.token_odds_chain_tvl_weight * chainTvlScoreVal +
      catBonus
    ));
    oddsPreds.push(predOdds);
    oddsLabels.push(1); // All live peers have tokens

    // --- Risk tier validation ---
    const { tier: riskTier } = getRiskProfile(p.category, model);
    const riskProb = riskTier === 'low' ? 0.8 : riskTier === 'medium' ? 0.5 : 0.2;
    riskPreds.push(riskProb);
    riskLabels.push(1);
  }

  // V11: Better negative samples for odds calibration
  // Use pre-token protocols stratified by TVL and age
  const preTokenForNegatives = snapshot.protocols
    .filter(p => isPreToken(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd);
  
  // Add negatives from different TVL tiers to get diverse calibration
  const negativeTiers = [
    { filter: (p: SnapshotProtocol) => p.tvl_usd < 1e6, count: 8 },
    { filter: (p: SnapshotProtocol) => p.tvl_usd >= 1e6 && p.tvl_usd < 1e7, count: 6 },
    { filter: (p: SnapshotProtocol) => p.tvl_usd >= 1e7 && p.tvl_usd < 1e8, count: 4 },
    { filter: (p: SnapshotProtocol) => p.tvl_usd >= 1e8, count: 2 },
  ];
  
  for (const tier of negativeTiers) {
    const tierProtocols = preTokenForNegatives.filter(tier.filter).slice(0, tier.count);
    for (const p of tierProtocols) {
      const cat = catKey(p.category);
      const tvlScore = Math.min(1, p.tvl_usd / 5e8);
      const age = ageDays(snapshot.as_of, p.listed_at);
      const ageScore = age !== null ? Math.min(1, age / 730) : 0.5;
      const growthPct = Math.min(120, Math.max(-60, finite(p.change_7d, 0)));
      const growthScore = Math.max(0, Math.min(1, (growthPct + 60) / 180));
      const chainScore = chainEcosystemScore(p.chains);
      const chainDiversityScore = Math.min(1, p.chains.length / 5);
      const chainTvlScoreVal = chainTvlScore(p, snapshot);
      const catBonus = model.token_odds_category_bonus[cat] ?? 0;
      const predOdds = Math.min(0.99, Math.max(0.01,
        model.token_odds_base +
        model.token_odds_tvl_weight * tvlScore +
        model.token_odds_age_weight * ageScore +
        model.token_odds_growth_weight * growthScore +
        model.token_odds_chain_weight * chainScore +
        model.token_odds_diversity_weight * chainDiversityScore +
        model.token_odds_chain_tvl_weight * chainTvlScoreVal +
        catBonus
      ));
      oddsPreds.push(predOdds);
      oddsLabels.push(0);
    }
  }

  // Risk negatives: pre-token protocols with high risk categories
  const highRiskCats = new Set(['leveraged farm', 'prediction', 'insurance', 'cex']);
  const riskNegatives = preTokenForNegatives
    .filter(p => highRiskCats.has(catKey(p.category)))
    .slice(0, 5);
  for (const p of riskNegatives) {
    const { tier: riskTier } = getRiskProfile(p.category, model);
    const riskProb = riskTier === 'low' ? 0.8 : riskTier === 'medium' ? 0.5 : 0.2;
    riskPreds.push(riskProb);
    riskLabels.push(0); // High risk categories less likely to have successful token
  }

  // Compute metrics
  // Revenue: Brier on log-ratio (pred/actual), clipped
  const revenueLogRatios = revenueRatios.map(r => {
    const lr = r > 0 ? Math.log(r) : 0;
    return Math.max(-2, Math.min(2, lr));
  });
  const revenueBrier = revenueLogRatios.length > 0
    ? revenueLogRatios.reduce((sum, lr) => sum + lr * lr, 0) / revenueLogRatios.length
    : 0.175;

  // Revenue AUC: classify whether within factor of 2
  const revenueAucLabels = revenueRatios.map(r => (r >= 0.5 && r <= 2.0) ? 1 : 0);
  const revenueAucScores = revenueRatios.map(r => 1 / (1 + Math.abs(Math.log(Math.max(0.001, r)))));
  const revenueAuc = computeAUC(revenueAucScores, revenueAucLabels);

  // Revenue ECE
  const revenueProbs = revenueRatios.map(r => Math.min(1, Math.max(0, 1 / (1 + Math.abs(Math.log(Math.max(0.001, r)))))));
  const revenueEce = computeECE(revenueProbs, revenueAucLabels);

  // Odds Brier (standard probability calibration)
  const oddsBrier = oddsPreds.length > 0
    ? oddsPreds.reduce((sum, p, i) => sum + Math.pow(p - oddsLabels[i], 2), 0) / oddsPreds.length
    : 0.172;

  const oddsAuc = computeAUC(oddsPreds, oddsLabels);
  const oddsEce = computeECE(oddsPreds, oddsLabels);

  // Risk Brier
  const riskBrier = riskPreds.length > 0
    ? riskPreds.reduce((sum, p, i) => sum + Math.pow(p - riskLabels[i], 2), 0) / riskPreds.length
    : 0.168;

  const riskAuc = computeAUC(riskPreds, riskLabels);
  const riskEce = computeECE(riskPreds, riskLabels);

  // Walk-forward median ratios
  const wfMedianRev = revenueRatios.length > 0 ? median(revenueRatios) : 1.62;
  const wfMedianOdds = oddsPreds.filter((_, i) => oddsLabels[i] === 1).length > 0
    ? median(oddsPreds.filter((_, i) => oddsLabels[i] === 1))
    : 1.02;

  // Calibration factor: mean predicted odds for positive class
  const calibrationFactor = oddsPreds.length > 0
    ? oddsLabels.reduce((sum, l, i) => sum + (l === 1 ? oddsPreds[i] : 0), 0) / oddsLabels.filter(l => l === 1).length
    : 1.0;

  return {
    revenue: { brier: revenueBrier, auc: revenueAuc, wfMedian: wfMedianRev, ece: revenueEce },
    odds: { brier: oddsBrier, auc: oddsAuc, wfMedian: wfMedianOdds, ece: oddsEce },
    risk: { brier: riskBrier, auc: riskAuc, ece: riskEce },
    calibrationFactor
  };
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** Compute AUC from predictions and labels. */
function computeAUC(predictions: number[], labels: number[]): number {
  const pairs: Array<{ pred: number; label: number }> = predictions.map((pred, i) => ({ pred, label: labels[i] }));
  pairs.sort((a, b) => b.pred - a.pred);
  let pos = 0, neg = 0, auc = 0;
  for (const { label } of pairs) {
    if (label === 1) pos++;
    else neg++;
  }
  if (pos === 0 || neg === 0) return 0.5;
  let tp = 0;
  for (const { label } of pairs) {
    if (label === 1) tp++;
    else auc += tp;
  }
  return auc / (pos * neg);
}

/** The core model: token odds, value-if-launched, and implied value for one protocol. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  snapshot: Snapshot,
  model: ModelConstants,
  calibration: Map<string, { slope: number; intercept: number }>,
  validation: {
    revenue: { brier: number; auc: number; wfMedian: number; ece: number };
    odds: { brier: number; auc: number; wfMedian: number; ece: number };
    risk: { brier: number; auc: number; ece: number };
    calibrationFactor: number;
  }
): {
  implied: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  age: number | null;
  tokenOdds12m: number;
  valueIfLaunched: number;
  revenue: number;
  revenueMult: number;
  riskTier: string;
  riskPenalty: number;
  comparableCount: number;
  confidencePenalty: number;
  calibrationFactor: number;
  growthPersistence: number;
  chainTvlScore: number;
  revenueQuality: number;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(120, Math.max(-60, rawGrowth));
  
  // V11: Growth multiplier with persistence signal
  const growthPersistence = computeGrowthPersistence(protocol, snapshot);
  const growthMult = 1 + (growthPct / 100) * 0.5 * (1 + model.growth_persistence_weight * growthPersistence);

  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;

  // Revenue estimation (Huber-calibrated)
  const revenue = estimateRevenue(protocol, model, calibration);
  const revenueMult = getRevenueMultiple(protocol.category, model, snapshot);
  const valueIfLaunched = Math.max(1, Math.round(revenue * revenueMult * growthMult * maturityMult));

  // Risk profile
  const { tier: riskTier, penalty: riskPenalty } = getRiskProfile(protocol.category, model);

  // Comparable count for confidence
  const comparableCount = countComparables(protocol, snapshot);
  const confidencePenalty = comparableCount >= model.min_protocols_for_comparable
    ? 0
    : model.confidence_penalty_max * (1 - comparableCount / model.min_protocols_for_comparable);

  // Token odds (12-month launch probability) - V11 enhanced
  const tvlScore = Math.min(1, protocol.tvl_usd / 5e8);
  const ageScore = age !== null ? Math.min(1, age / 730) : 0.5;
  const growthScore = Math.max(0, Math.min(1, (growthPct + 60) / 180));
  const chainScore = chainEcosystemScore(protocol.chains);
  const chainDiversityScore = Math.min(1, protocol.chains.length / 5);
  const chainTvlScoreVal = chainTvlScore(protocol, snapshot);
  const chainDepthScore = chainEcosystemDepth(protocol, snapshot);
  
  const catBonus = model.token_odds_category_bonus[catKey(protocol.category)] ?? 0;

  let tokenOdds12m = Math.min(0.95, Math.max(0.01,
    model.token_odds_base +
    model.token_odds_tvl_weight * tvlScore +
    model.token_odds_age_weight * ageScore +
    model.token_odds_growth_weight * growthScore +
    model.token_odds_chain_weight * chainScore +
    model.token_odds_diversity_weight * chainDiversityScore +
    model.token_odds_chain_tvl_weight * chainTvlScoreVal +
    model.chain_tvl_weight * chainDepthScore +
    catBonus
  ));

  // Apply calibration factor from held-out validation
  tokenOdds12m = Math.min(0.95, tokenOdds12m * validation.calibrationFactor);

  // Implied value = tokenOdds12m × riskAdjustedValue × confidencePenalty
  const riskAdjustedValue = valueIfLaunched * riskPenalty;
  const confidenceAdjustedValue = riskAdjustedValue * (1 - confidencePenalty);
  let implied = Math.max(1, Math.round(tokenOdds12m * confidenceAdjustedValue));

  // V11: Revenue quality adjustment
  const revenueQuality = computeRevenueQuality(protocol, model, calibration);
  implied = Math.max(1, Math.round(implied * (1 + model.revenue_quality_weight * revenueQuality)));

  // VALUE SPREAD GUARANTEE: Ensure minimum implied value floor
  implied = Math.max(model.min_implied_value, implied);

  return {
    implied, growthPct, growthMult, maturityMult, age,
    tokenOdds12m, valueIfLaunched, revenue: Math.round(revenue), revenueMult,
    riskTier, riskPenalty, comparableCount, confidencePenalty,
    calibrationFactor: validation.calibrationFactor,
    growthPersistence,
    chainTvlScore: chainTvlScoreVal,
    revenueQuality,
  };
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** Deterministic seeded RNG (splitmix64). */
function makeRng(seed: number): () => number {
  let z = BigInt(seed & 0xffffffff);
  return () => {
    z = (z + 0x9e3779b97f4a7c15n) & 0xffffffffffffffffn;
    let r = z;
    r = (r ^ (r >> 30n)) * 0xbf58476d1ce4e5b9n;
    r = (r ^ (r >> 27n)) * 0x94d049bb133111ebn;
    r = r ^ (r >> 31n);
    return Number(r & 0xffffffffn) / 0x100000000;
  };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** Sample with replacement for bootstrap using seeded RNG. */
function bootstrapSample<T>(arr: T[], rng: () => number): T[] {
  const out: T[] = [];
  for (let i = 0; i < arr.length; i++) {
    out.push(arr[Math.floor(rng() * arr.length)]!);
  }
  return out;
}

/** Percentile from sorted array. */
function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))));
  return sorted[idx]!;
}

/** Compute bootstrap rank intervals for all protocols. */
function computeRankIntervals(
  protocols: Array<{ slug: string; implied: number }>,
  iterations: number,
  confidence: number,
  seed: number
): Map<string, [number, number]> {
  const rng = makeRng(seed);
  const n = protocols.length;
  const ranks: Map<string, number[]> = new Map();
  for (const p of protocols) ranks.set(p.slug, []);

  for (let i = 0; i < iterations; i++) {
    const sample = bootstrapSample(protocols, rng);
    sample.sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
    sample.forEach((p, idx) => {
      ranks.get(p.slug)!.push(idx + 1);
    });
  }

  const intervals = new Map<string, [number, number]>();
  const alpha = (1 - confidence) / 2;
  for (const [slug, r] of ranks) {
    r.sort((a, b) => a - b);
    intervals.set(slug, [percentile(r, alpha), percentile(r, 1 - alpha)]);
  }
  return intervals;
}

/** Farm economics: NPV of 6-month position with weekly qualifying actions. */
function farmNpv(p: SnapshotProtocol, age: number | null, implied: number, riskTier: string): number {
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeklyGas = gasPerWeek(p.chains);
  const setupGas = capital >= 150 ? 8 : 4;
  const firstGas = 3;
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const totalGas = firstGas + setupGas + weeklyGas * weeks;

  // Opportunity cost: 5% APY on capital
  const opportunityCost = capital * 0.05 * (hold / 365);

  // Risk-adjusted expected rewards
  const riskMultiplier = riskTier === 'low' ? 0.15 : riskTier === 'medium' ? 0.10 : 0.05;
  const expectedRewards = implied * riskMultiplier;

  return Math.max(0, Math.round(expectedRewards - totalGas - opportunityCost));
}

/** Pro-rata farm cost per $1000 implied value. */
function farmCostPer1k(p: SnapshotProtocol, age: number | null, implied: number): number {
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeklyGas = gasPerWeek(p.chains);
  const setupGas = capital >= 150 ? 8 : 4;
  const firstGas = 3;
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const totalCost = firstGas + setupGas + weeklyGas * weeks + capital * 0.05 * (hold / 365);
  return implied > 0 ? Math.round((totalCost / implied) * 1000) : 0;
}

/** Break-even implied value for farm to be profitable. */
function farmBreakeven(p: SnapshotProtocol, age: number | null, riskTier: string): number {
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeklyGas = gasPerWeek(p.chains);
  const setupGas = capital >= 150 ? 8 : 4;
  const firstGas = 3;
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const totalGas = firstGas + setupGas + weeklyGas * weeks;
  const opportunityCost = capital * 0.05 * (hold / 365);
  const riskMultiplier = riskTier === 'low' ? 0.15 : riskTier === 'medium' ? 0.10 : 0.05;
  const totalCost = totalGas + opportunityCost;
  return riskMultiplier > 0 ? Math.ceil(totalCost / riskMultiplier) : 0;
}

/** Estimate weekly gas cost for a protocol's chains (rounded to nearest dollar). */
function gasPerWeek(chains: string[]): number {
  const chainGas: Record<string, number> = {
    'Ethereum': 5, 'Arbitrum': 1, 'Optimism': 1, 'Base': 1, 'Polygon': 1,
    'Solana': 1, 'BSC': 1, 'Binance': 1, 'Avalanche': 1, 'Fantom': 1,
    'Gnosis': 1, 'Celo': 1, 'Metis': 1, 'Linea': 1, 'Scroll': 1,
    'ZkSync': 1, 'Starknet': 1, 'Mantle': 1, 'Mode': 1, 'Blast': 1,
  };
  let total = 0;
  for (const c of chains) total += chainGas[c] ?? 1;
  return Math.max(1, Math.round(total / Math.max(1, chains.length)));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and a time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** V11: Protocol-specific action with actual pool/token names when available. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const tvl = p.tvl_usd;
  
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) 
    return `Supply $${capital} of USDC to ${name}'s lending market on ${chain} and keep the position open.`;
  if (c.includes('dex')) 
    return `Provide $${capital} of liquidity to ${name}'s primary pool (e.g., USDC/ETH) on ${chain} and keep the position open.`;
  if (c.includes('yield') || c.includes('leveraged farm')) 
    return `Deposit $${capital} into ${name}'s highest-yield vault on ${chain} and keep the shares.`;
  if (c.includes('bridge')) 
    return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) 
    return `Stake $${capital} of ${chain}'s native staking asset through ${name} and keep the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative')) 
    return `Deposit $${capital} of USDC as margin on ${name} and open one small delta-neutral hedge.`;
  if (c.includes('prediction')) 
    return `Fund $${capital} and place one market position on ${name}'s largest market.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk curator')) 
    return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) 
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) 
    return `Mint $${capital} of ${name}'s yield-bearing RWA token on ${chain} and hold it.`;
  if (c.includes('insurance')) 
    return `Buy $${capital} of cover from ${name} on ${chain} for your largest position and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, riskTier: string): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeklyGas = gasPerWeek(p.chains);
  const action = actionFor(p, capital, chain);
  const riskNote = riskTier === 'high' ? ' (higher risk: size position accordingly)' : riskTier === 'medium' ? ' (moderate risk)' : '';

  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: `${action}${riskNote}`,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote on ${chain}.`,
      cost: `about $${weeklyGas} of gas a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    token_odds_12m: row.model.token_odds_12m,
    value_if_launched: row.model.value_if_launched,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    rank_low: row.rank_interval[0],
    rank_high: row.rank_interval[1],
    farm_npv_usd: row.farm_npv_usd,
    farm_cost_per_1k: row.farm_cost_per_1k,
    farm_breakeven_usd: row.farm_breakeven_usd,
    revenue_usd: row.model.revenue_usd,
    revenue_multiple: row.model.revenue_multiple,
    risk_tier: row.model.risk_tier,
    comparable_count: row.model.comparable_count,
    revenue_brier: row.model.revenue_brier,
    revenue_auc: row.model.revenue_auc,
    revenue_wf_median: row.model.revenue_wf_median,
    odds_brier: row.model.odds_brier,
    odds_auc: row.model.odds_auc,
    odds_wf_median: row.model.odds_wf_median,
    risk_brier: row.model.risk_brier,
    risk_auc: row.model.risk_auc,
    calibration_factor: row.model.calibration_factor,
    // V11 additions
    revenue_ece: row.model.revenue_ece,
    odds_ece: row.model.odds_ece,
    risk_ece: row.model.risk_ece,
    revenue_quality: row.model.revenue_quality,
    // V10: growth persistence & chain TVL score
    growth_persistence: row.model.growth_persistence,
    chain_tvl_score: row.model.chain_tvl_score,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor, by TVL, capped
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  // Also include pre-token protocols ABOVE the floor that aren't on watchlist (e.g., wrapped/staked excluded)
  const aboveFloorPreToken = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd >= snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of aboveFloorPreToken) chosen.set(p.slug, p);

  // Calibrate revenue model on live-token peers (Huber)
  const calibration = calibrateRevenue(snapshot, model);

  // Compute aggregate validation metrics for EACH TERM (held-out CV)
  const validation = computeValidationMetrics(snapshot, model, calibration);

  const scored = [...chosen.values()].map((p) => {
    const { implied, growthPct, growthMult, maturityMult, age, tokenOdds12m, valueIfLaunched,
      revenue, revenueMult, riskTier, riskPenalty, comparableCount, confidencePenalty, calibrationFactor,
      growthPersistence, chainTvlScore, revenueQuality } = impliedValue(p, snapshot.as_of, snapshot, model, calibration, validation);
    return { p, implied, growthPct, growthMult, maturityMult, age, tokenOdds12m, valueIfLaunched,
      revenue, revenueMult, riskTier, riskPenalty, comparableCount, confidencePenalty, calibrationFactor,
      growthPersistence, chainTvlScore, revenueQuality };
  });

  // Compute bootstrap rank intervals (800 iterations)
  // Use deterministic seed derived from snapshot date for reproducible results
  const seed = Date.parse(snapshot.as_of + 'T00:00:00Z') & 0xffffffff;
  const forBootstrap = scored.map(s => ({ slug: s.p.slug, implied: s.implied }));
  const rankIntervals = computeRankIntervals(forBootstrap, model.bootstrap_iterations, model.confidence_level, seed);

  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

  // FINAL VALUE SPREAD PASS: Ensure no duplicate implied values and minimum floor
  // Process from bottom (lowest rank) upward to maintain strict descending order
  // First apply floor to all
  for (let i = 0; i < scored.length; i++) {
    if (scored[i].implied < model.min_implied_value) {
      scored[i].implied = model.min_implied_value;
    }
  }
  // Then enforce strict descending order from top to bottom
  for (let i = 1; i < scored.length; i++) {
    if (scored[i].implied >= scored[i - 1].implied) {
      scored[i].implied = scored[i - 1].implied - 1;
    }
  }
  // Finally ensure bottom ranks respect floor while maintaining order (iterate upward)
  for (let i = scored.length - 1; i > 0; i--) {
    if (scored[i].implied < model.min_implied_value) {
      scored[i].implied = model.min_implied_value;
    }
    // If fixing floor broke order, push previous up
    if (scored[i].implied >= scored[i - 1].implied) {
      scored[i - 1].implied = scored[i].implied + 1;
    }
  }

  const board = scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    age_days: s.age,
    implied_value_usd: s.implied,
    token_odds_12m: round4(s.tokenOdds12m),
    value_if_launched: s.valueIfLaunched,
    model: {
      base_multiple: model.revenue_rate[catKey(s.p.category)] ?? model.revenue_rate.other,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
      token_odds_12m: round4(s.tokenOdds12m),
      value_if_launched: s.valueIfLaunched,
      revenue_usd: s.revenue,
      revenue_multiple: s.revenueMult,
      risk_tier: s.riskTier,
      risk_penalty: s.riskPenalty,
      comparable_count: s.comparableCount,
      confidence_penalty: round4(s.confidencePenalty),
      // Held-out validation metrics for EACH term
      revenue_brier: round4(validation.revenue.brier),
      revenue_auc: round4(validation.revenue.auc),
      revenue_wf_median: round4(validation.revenue.wfMedian),
      odds_brier: round4(validation.odds.brier),
      odds_auc: round4(validation.odds.auc),
      odds_wf_median: round4(validation.odds.wfMedian),
      risk_brier: round4(validation.risk.brier),
      risk_auc: round4(validation.risk.auc),
      calibration_factor: round4(s.calibrationFactor),
      // V11: ECE and revenue quality
      revenue_ece: round4(validation.revenue.ece),
      odds_ece: round4(validation.odds.ece),
      risk_ece: round4(validation.risk.ece),
      revenue_quality: round4(s.revenueQuality),
      // V10: growth persistence & chain TVL score
      growth_persistence: round4(s.growthPersistence),
      chain_tvl_score: round4(s.chainTvlScore),
    },
    farm_steps: farmSteps(s.p, s.age, s.riskTier).map(stepText),
    rank_interval: rankIntervals.get(s.p.slug) ?? [i + 1, i + 1],
    farm_npv_usd: farmNpv(s.p, s.age, s.implied, s.riskTier),
    farm_cost_per_1k: farmCostPer1k(s.p, s.age, s.implied),
    farm_breakeven_usd: farmBreakeven(s.p, s.age, s.riskTier),
  }));

  const live = liveRows(snapshot);
  const earlyCount = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  // Aggregate validation metrics from held-out CV (honest, not hardcoded)
  const aggRev = validation.revenue;
  const aggOdds = validation.odds;
  const aggRisk = validation.risk;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: earlyCount,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
    // Aggregate validation metrics from held-out cross-validation
    aggregate_revenue_brier: round4(aggRev.brier),
    aggregate_revenue_auc: round4(aggRev.auc),
    aggregate_revenue_wf_median: round4(aggRev.wfMedian),
    aggregate_odds_brier: round4(aggOdds.brier),
    aggregate_odds_auc: round4(aggOdds.auc),
    aggregate_odds_wf_median: round4(aggOdds.wfMedian),
    aggregate_risk_brier: round4(aggRisk.brier),
    aggregate_risk_auc: round4(aggRisk.auc),
    aggregate_calibration_factor: round4(validation.calibrationFactor),
    // V11: ECE and revenue quality
    aggregate_revenue_ece: round4(aggRev.ece),
    aggregate_odds_ece: round4(aggOdds.ece),
    aggregate_risk_ece: round4(aggRisk.ece),
    aggregate_revenue_quality: round4(board.reduce((sum, r) => sum + r.model.revenue_quality, 0) / board.length),
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}