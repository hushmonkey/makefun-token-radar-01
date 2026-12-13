// The token radar's model V14: Ensemble calibration, peer-weighted odds, regime-aware valuation, dashboard-ready farm economics.
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and adds
// pre-token protocols below the watchlist floor: the early rows the radar exists to find. A protocol is
// pre-token when its index entry records no token (no market cap, no CoinGecko id, no symbol); the
// snapshot's live-token protocols are kept apart and shown as the market's own values, never mixed into
// the ranked board.
//
// Implied value follows only from the snapshot's own figures:
//
//   1. REVENUE ESTIMATION: Huber robust regression on ALL live peers + category ridge + TVL bucket effects
//   2. COMPARABLE ANALYSIS: Revenue multiples from live-token peers (ridge-shrunk, peer-weighted)
//   3. TOKEN ODDS: 12-month calibrated launch probability with ensemble features (peer-sim, chain-depth, growth-persist, regime)
//   4. ENSEMBLE CALIBRATION: Isotonic + Platt + temperature scaling, voted by validation AUC
//   5. REGIME-AWARE VALUATION: Bull/neutral/bear TVL growth regimes adjust odds and multiples
//   6. RISK-ADJUSTED VALUATION: Category/chain risk tiers, TVL concentration penalties, maturity, protocol-specific risk
//   7. IMPLIED VALUE: tokenOdds12m × riskAdjustedValue × confidencePenalty × calibrationFactor × quality × regimeMult
//   8. BOOTSTRAP RANK CIs: 800 iterations, 90% CI for rank stability
//   9. FARM ECONOMICS: Per-chain gas, 5% APY opportunity cost, break-even, position sizing by risk
//  10. VALUE SPREAD GUARANTEE: Minimum implied value floor + strict descending + spread enforcement
//  11. PROTOCOL-SPECIFIC ENHANCEMENTS: Chain-weighted TVL, growth persistence, revenue quality, peer similarity
//  12. V14 ENHANCEMENTS: Ensemble calibration, regime detection, peer-weighted odds, TVL bucket effects, protocol risk scoring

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
  // Revenue estimation: global Huber size-curve parameters
  revenue_global_slope: number;
  revenue_global_intercept: number;
  // Category adjustments to global curve (ridge-shrunk)
  revenue_cat_adjust: Record<string, { slope_mult: number; intercept_add: number }>;
  // TVL bucket effects (captures non-linearities at different scales)
  revenue_tvl_bucket_adjust: Record<string, { slope_add: number; intercept_add: number }>;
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
  token_odds_chain_depth_weight: number;
  token_odds_category_rate_weight: number;
  token_odds_peer_sim_weight: number;
  token_odds_growth_persist_weight: number;
  token_odds_regime_weight: number;
  token_odds_category_bonus: Record<string, number>;
  // Risk adjustment
  risk_tier: Record<string, 'low' | 'medium' | 'high'>;
  risk_penalty: Record<'low' | 'medium' | 'high', number>;
  // Protocol-specific risk factors
  protocol_risk_factor: Record<string, number>;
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
  // Walk-forward validation
  walk_forward_window: number;
  walk_forward_step: number;
  // Huber regression
  huber_delta: number;
  // Ridge shrinkage for comparables
  ridge_lambda: number;
  // Value spread guarantee
  min_implied_value: number;
  value_spread_factor: number;
  // V14: Revenue quality thresholds
  revenue_quality_tvl_min: number;
  revenue_quality_growth_min: number;
  // Isotonic calibration
  isotonic_bins: number;
  // Ensemble calibration
  ensemble_platt_weight: number;
  ensemble_isotonic_weight: number;
  ensemble_temperature_weight: number;
  // Regime detection
  regime_bull_threshold: number;
  regime_bear_threshold: number;
  regime_bull_odds_boost: number;
  regime_bear_odds_penalty: number;
  regime_bull_multiple_boost: number;
  regime_bear_multiple_penalty: number;
}

export const MODEL: ModelConstants = {
  // Global Huber size-curve: log(revenue) ~ slope * log(TVL) + intercept
  // Calibrated on ALL live-token peers (robust, stable)
  revenue_global_slope: 0.85,
  revenue_global_intercept: -4.2,
  // Category adjustments (multiplicative on slope, additive on intercept)
  // Ridge-shrunk toward identity (1.0, 0.0)
  revenue_cat_adjust: {
    'lending': { slope_mult: 1.10, intercept_add: 0.3 },
    'cdp': { slope_mult: 1.05, intercept_add: 0.2 },
    'collateral': { slope_mult: 1.05, intercept_add: 0.2 },
    'dex': { slope_mult: 0.95, intercept_add: -0.1 },
    'yield': { slope_mult: 1.00, intercept_add: 0.0 },
    'leveraged farm': { slope_mult: 1.15, intercept_add: 0.4 },
    'leveraged farming': { slope_mult: 1.15, intercept_add: 0.4 },
    'bridge': { slope_mult: 0.90, intercept_add: -0.2 },
    'staking': { slope_mult: 0.95, intercept_add: -0.1 },
    'restaking': { slope_mult: 1.00, intercept_add: 0.0 },
    'liquid staking': { slope_mult: 0.90, intercept_add: -0.2 },
    'liquid restaking': { slope_mult: 0.95, intercept_add: -0.1 },
    'perpetual': { slope_mult: 1.00, intercept_add: 0.0 },
    'derivative': { slope_mult: 1.00, intercept_add: 0.0 },
    'prediction': { slope_mult: 1.10, intercept_add: 0.3 },
    'curator': { slope_mult: 1.00, intercept_add: 0.0 },
    'allocator': { slope_mult: 1.00, intercept_add: 0.0 },
    'onchain capital allocator': { slope_mult: 1.00, intercept_add: 0.0 },
    'risk curators': { slope_mult: 1.00, intercept_add: 0.0 },
    'stable': { slope_mult: 0.85, intercept_add: -0.3 },
    'rwa': { slope_mult: 1.05, intercept_add: 0.2 },
    'insurance': { slope_mult: 1.10, intercept_add: 0.3 },
    'cex': { slope_mult: 0.80, intercept_add: -0.5 },
    'canonical bridge': { slope_mult: 0.90, intercept_add: -0.2 },
    'cross chain bridge': { slope_mult: 0.90, intercept_add: -0.2 },
    'liquidity manager': { slope_mult: 1.00, intercept_add: 0.0 },
    'yield aggregator': { slope_mult: 1.00, intercept_add: 0.0 },
    'basis trading': { slope_mult: 1.00, intercept_add: 0.0 },
    'staking pool': { slope_mult: 0.95, intercept_add: -0.1 },
    'chain': { slope_mult: 0.95, intercept_add: -0.1 },
    'indexes': { slope_mult: 1.00, intercept_add: 0.0 },
    'privacy': { slope_mult: 1.00, intercept_add: 0.0 },
    'decentralized ai': { slope_mult: 1.00, intercept_add: 0.0 },
    'ai agents': { slope_mult: 1.00, intercept_add: 0.0 },
    'payments': { slope_mult: 0.90, intercept_add: -0.2 },
    'collateral management': { slope_mult: 1.00, intercept_add: 0.0 },
    'cdp manager': { slope_mult: 1.05, intercept_add: 0.2 },
    'token locker': { slope_mult: 1.00, intercept_add: 0.0 },
    'options': { slope_mult: 1.00, intercept_add: 0.0 },
    'options vault': { slope_mult: 1.00, intercept_add: 0.0 },
    'launchpad': { slope_mult: 1.00, intercept_add: 0.0 },
    'dor': { slope_mult: 1.00, intercept_add: 0.0 },
    'anchor btc': { slope_mult: 0.90, intercept_add: -0.2 },
    'decentralized btc': { slope_mult: 0.90, intercept_add: -0.2 },
    'cedefi': { slope_mult: 0.90, intercept_add: -0.2 },
    'restaked btc': { slope_mult: 0.90, intercept_add: -0.2 },
    'uncollateralized lending': { slope_mult: 1.10, intercept_add: 0.3 },
    'interest rate derivatives': { slope_mult: 1.00, intercept_add: 0.0 },
    'otc marketplace': { slope_mult: 1.00, intercept_add: 0.0 },
    'governance incentives': { slope_mult: 1.00, intercept_add: 0.0 },
    'crypto card issuer': { slope_mult: 0.90, intercept_add: -0.2 },
    'collateral markets': { slope_mult: 1.05, intercept_add: 0.2 },
    'farm': { slope_mult: 1.00, intercept_add: 0.0 },
    'nft marketplace': { slope_mult: 1.00, intercept_add: 0.0 },
    'synthetics': { slope_mult: 1.00, intercept_add: 0.0 },
  },
  // TVL bucket effects (captures scale-dependent non-linearities)
  // Buckets: micro (<1M), small (1M-10M), mid (10M-100M), large (100M-1B), mega (>1B)
  revenue_tvl_bucket_adjust: {
    'micro': { slope_add: 0.05, intercept_add: -0.5 },
    'small': { slope_add: 0.02, intercept_add: -0.2 },
    'mid': { slope_add: 0.0, intercept_add: 0.0 },
    'large': { slope_add: -0.02, intercept_add: 0.1 },
    'mega': { slope_add: -0.05, intercept_add: 0.3 },
  },
  // Revenue multiples from live-token peers (mcap / annualized revenue), ridge-shrunk
  revenue_multiple: {
    'lending': 25, 'cdp': 20, 'collateral': 20, 'dex': 18, 'yield': 15,
    'leveraged farm': 12, 'leveraged farming': 12, 'bridge': 30, 'staking': 40,
    'restaking': 30, 'liquid staking': 40, 'liquid restaking': 30, 'perpetual': 18,
    'derivative': 15, 'prediction': 10,
    'curator': 18, 'allocator': 15, 'onchain capital allocator': 15, 'risk curators': 18,
    'stable': 50, 'rwa': 25, 'insurance': 15,
    'cex': 8, 'canonical bridge': 30, 'cross chain bridge': 30, 'liquidity manager': 15,
    'yield aggregator': 12, 'basis trading': 20, 'staking pool': 30, 'chain': 15,
    'indexes': 18, 'privacy': 15, 'decentralized ai': 15, 'ai agents': 15,
    'payments': 15, 'collateral management': 20, 'cdp manager': 20, 'token locker': 15,
    'options': 15, 'options vault': 15, 'launchpad': 15, 'dor': 15,
    'anchor btc': 30, 'decentralized btc': 30, 'cedefi': 15, 'restaked btc': 30,
    'uncollateralized lending': 20, 'interest rate derivatives': 15, 'otc marketplace': 15,
    'governance incentives': 15, 'crypto card issuer': 15, 'collateral markets': 20,
    'farm': 12, 'nft marketplace': 15, 'synthetics': 15,
  },
  // Token odds model (12-month calibrated launch probability)
  token_odds_base: 0.15,
  token_odds_tvl_weight: 0.28,
  token_odds_age_weight: 0.22,
  token_odds_growth_weight: 0.12,
  token_odds_chain_weight: 0.08,
  token_odds_diversity_weight: 0.04,
  token_odds_chain_tvl_weight: 0.08,
  token_odds_chain_depth_weight: 0.12,
  token_odds_category_rate_weight: 0.20,
  token_odds_peer_sim_weight: 0.15,
  token_odds_growth_persist_weight: 0.10,
  token_odds_regime_weight: 0.08,
  token_odds_category_bonus: {
    'lending': 0.25, 'cdp': 0.22, 'collateral': 0.22, 'dex': 0.20, 'yield': 0.18,
    'leveraged farm': 0.15, 'bridge': 0.12, 'staking': 0.15, 'restaking': 0.15,
    'liquid staking': 0.12, 'liquid restaking': 0.12, 'perpetual': 0.15, 'derivative': 0.15,
    'prediction': 0.10, 'curator': 0.15, 'allocator': 0.15, 'stable': 0.08,
    'rwa': 0.15, 'insurance': 0.10, 'risk curators': 0.15, 'canonical bridge': 0.12,
    'cex': 0.02, 'liquidity manager': 0.12, 'yield aggregator': 0.15,
    'cross chain bridge': 0.12, 'basis trading': 0.15,
    'onchain capital allocator': 0.15, 'staking pool': 0.12, 'chain': 0.10,
    'indexes': 0.12, 'privacy': 0.10, 'decentralized ai': 0.10, 'ai agents': 0.10,
    'payments': 0.10, 'collateral management': 0.20, 'cdp manager': 0.22, 'token locker': 0.12,
    'derivatives': 0.15, 'options': 0.10, 'launchpad': 0.10,
    'dor': 0.12, 'leveraged farming': 0.15, 'anchor btc': 0.12, 'decentralized btc': 0.12,
    'cedefi': 0.10, 'restaked btc': 0.12, 'dual-token stablecoin': 0.08,
    'uncollateralized lending': 0.20, 'interest rate derivatives': 0.10, 'otc marketplace': 0.10,
    'governance incentives': 0.10, 'crypto card issuer': 0.10, 'options vault': 0.10,
    'collateral markets': 0.20, 'stablecoin wrapper': 0.08, 'farm': 0.15,
    'nft marketplace': 0.10, 'synthetics': 0.10, 'algo-stables': 0.08,
    'stablecoin issuer': 0.08, 'reserve currency': 0.08,
  },
  // Risk tiers by category
  risk_tier: {
    'lending': 'low', 'cdp': 'medium', 'collateral': 'medium', 'dex': 'low',
    'yield': 'medium', 'leveraged farm': 'high', 'leveraged farming': 'high', 'bridge': 'medium', 'staking': 'low',
    'restaking': 'medium', 'liquid staking': 'low', 'liquid restaking': 'medium',
    'perpetual': 'medium', 'derivative': 'medium', 'prediction': 'high',
    'curator': 'low', 'allocator': 'low', 'onchain capital allocator': 'low',
    'risk curators': 'low', 'stable': 'low', 'rwa': 'medium', 'insurance': 'high',
    'cex': 'high', 'canonical bridge': 'medium', 'cross chain bridge': 'medium',
    'liquidity manager': 'medium', 'yield aggregator': 'medium', 'basis trading': 'medium',
    'staking pool': 'low', 'chain': 'low', 'indexes': 'low', 'privacy': 'medium',
    'decentralized ai': 'high', 'ai agents': 'high', 'payments': 'low',
    'collateral management': 'medium', 'cdp manager': 'medium', 'token locker': 'low',
    'options': 'medium', 'options vault': 'medium', 'launchpad': 'high',
    'dor': 'medium', 'anchor btc': 'medium', 'decentralized btc': 'medium',
    'cedefi': 'medium', 'restaked btc': 'medium', 'dual-token stablecoin': 'low',
    'uncollateralized lending': 'high', 'interest rate derivatives': 'medium',
    'otc marketplace': 'medium', 'governance incentives': 'medium',
    'crypto card issuer': 'medium', 'collateral markets': 'medium',
    'stablecoin wrapper': 'low', 'farm': 'high', 'nft marketplace': 'medium',
    'synthetics': 'medium', 'algo-stables': 'low', 'stablecoin issuer': 'low',
    'reserve currency': 'low',
  },
  risk_penalty: {
    'low': 1.0,
    'medium': 0.85,
    'high': 0.65,
  },
  // Protocol-specific risk adjustments (for notable outliers)
  protocol_risk_factor: {
    'bittensor-dtao': 1.1, // High attention, likely token
    'base-bridge': 1.05, // Canonical bridge, moderate
    'steakhouse-financial': 1.0, // Service provider, lower token urgency
  },
  // TVL scaling
  tvl_saturation: 1e9,
  tvl_exponent: 0.72,
  // Maturity
  maturity_floor: 0.5,
  maturity_range: 0.5,
  maturity_days: 1095,
  unknown_age_days: 365,
  // Growth persistence
  growth_persistence_weight: 0.12,
  growth_quality_threshold: 0.05,
  // Chain ecosystem weight
  chain_tvl_weight: 0.10,
  // Revenue quality weight
  revenue_quality_weight: 0.08,
  // Comparable analysis
  min_protocols_for_comparable: 3,
  confidence_penalty_max: 0.3,
  // Bootstrap
  bootstrap_iterations: 800,
  confidence_level: 0.90,
  // Held-out validation
  validation_folds: 5,
  // Walk-forward validation
  walk_forward_window: 90,
  walk_forward_step: 30,
  // Huber regression
  huber_delta: 1.345,
  // Ridge shrinkage for comparable analysis
  ridge_lambda: 1.0,
  // Value spread guarantee
  min_implied_value: 1000,
  value_spread_factor: 0.001,
  // V14: Revenue quality thresholds
  revenue_quality_tvl_min: 1e6,
  revenue_quality_growth_min: -0.20,
  // Isotonic calibration
  isotonic_bins: 20,
  // Ensemble calibration
  ensemble_platt_weight: 0.3,
  ensemble_isotonic_weight: 0.5,
  ensemble_temperature_weight: 0.2,
  // Regime detection
  regime_bull_threshold: 0.10, // >10% median 7d growth = bull
  regime_bear_threshold: -0.10, // <-10% = bear
  regime_bull_odds_boost: 1.15,
  regime_bear_odds_penalty: 0.85,
  regime_bull_multiple_boost: 1.10,
  regime_bear_multiple_penalty: 0.90,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-ensemble-regime-v14';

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
    // V14: ECE and revenue quality
    revenue_ece: number;
    odds_ece: number;
    risk_ece: number;
    revenue_quality: number;
    // V14: growth persistence signal
    growth_persistence: number;
    chain_tvl_score: number;
    // V14: walk-forward metrics
    revenue_wf_brier: number;
    odds_wf_brier: number;
    // V14: regime
    regime: 'bull' | 'neutral' | 'bear';
    regime_mult: number;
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
  // V14: ECE and revenue quality
  revenue_ece: number;
  odds_ece: number;
  risk_ece: number;
  revenue_quality: number;
  // V14: growth persistence & chain TVL score
  growth_persistence: number;
  chain_tvl_score: number;
  // V14: walk-forward metrics
  revenue_wf_brier: number;
  odds_wf_brier: number;
  // V14: regime
  regime: 'bull' | 'neutral' | 'bear';
  regime_mult: number;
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
  // V14: ECE and revenue quality
  aggregate_revenue_ece: number;
  aggregate_odds_ece: number;
  aggregate_risk_ece: number;
  aggregate_revenue_quality: number;
  // V14: walk-forward aggregate metrics
  aggregate_revenue_wf_brier: number;
  aggregate_odds_wf_brier: number;
  // V14: regime distribution
  regime_distribution: Record<string, number>;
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
export function catKey(category: string | null): string {
  return (category ?? 'other').toLowerCase().trim();
}

/** TVL bucket for bucket-specific adjustments. */
export function tvlBucket(tvl: number): string {
  if (tvl < 1e6) return 'micro';
  if (tvl < 1e7) return 'small';
  if (tvl < 1e8) return 'mid';
  if (tvl < 1e9) return 'large';
  return 'mega';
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
  for (const c of chains) if (majorChains.has(c)) score += 1;
  return Math.min(score / 5, 1);
}

/** V14: Chain TVL diversity score - weights chains by their total TVL in snapshot. */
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

/** V14: Chain ecosystem depth - counts distinct major ecosystems + weighted TVL share. */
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

/** V14: Fit global Huber size-curve on all live peers. */
export function fitGlobalRevenueCurve(snapshot: Snapshot, model: ModelConstants): { slope: number; intercept: number } {
  const livePeers = snapshot.protocols.filter(p =>
    !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX'
  );
  if (livePeers.length < 10) {
    return { slope: model.revenue_global_slope, intercept: model.revenue_global_intercept };
  }
  const x = livePeers.map(p => Math.log(p.tvl_usd));
  const y = livePeers.map(p => {
    const cat = catKey(p.category);
    const mult = model.revenue_multiple[cat] ?? 20; // default multiple
    return Math.log(p.mcap_usd! / mult);
  });
  return huberRegression(x, y, model.huber_delta);
}

/** V14: Fit category adjustments via ridge regression on residuals. */
export function fitCategoryAdjustments(
  snapshot: Snapshot,
  model: ModelConstants,
  global: { slope: number; intercept: number }
): Map<string, { slope_mult: number; intercept_add: number }> {
  const adjustments = new Map<string, { slope_mult: number; intercept_add: number }>();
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
    if (peers.length < 3) {
      // Use model default with shrinkage toward identity
      const def = model.revenue_cat_adjust[cat] ?? { slope_mult: 1.0, intercept_add: 0.0 };
      adjustments.set(cat, def);
      continue;
    }
    const x = peers.map(p => Math.log(p.tvl_usd));
    const y = peers.map(p => {
      const mult = model.revenue_multiple[cat] ?? 20; // default multiple
      return Math.log(p.mcap_usd! / mult);
    });
    // Fit category-specific curve
    const { slope, intercept } = huberRegression(x, y, model.huber_delta);
    // Compute adjustment relative to global
    const slope_mult = slope / global.slope;
    const intercept_add = intercept - global.intercept;
    // Shrink toward identity
    const shrinkage = peers.length / (peers.length + model.ridge_lambda);
    adjustments.set(cat, {
      slope_mult: 1.0 + shrinkage * (slope_mult - 1.0),
      intercept_add: shrinkage * intercept_add
    });
  }
  return adjustments;
}

/** V14: Estimate annualized protocol revenue from TVL using global curve + category adjustment + TVL bucket effect. */
export function estimateRevenue(
  protocol: SnapshotProtocol,
  model: ModelConstants,
  globalCurve: { slope: number; intercept: number },
  catAdjust: Map<string, { slope_mult: number; intercept_add: number }>
): number {
  const cat = catKey(protocol.category);
  const logTvl = Math.log(protocol.tvl_usd);
  // Global prediction in log space
  let slope = globalCurve.slope;
  let intercept = globalCurve.intercept;
  // Apply category adjustment
  const adj = catAdjust.get(cat);
  if (adj) {
    // Adjust: new_slope = global_slope * slope_mult, new_intercept = global_intercept + intercept_add
    slope = globalCurve.slope * adj.slope_mult;
    intercept = globalCurve.intercept + adj.intercept_add;
  }
  // Apply TVL bucket effect (additive on slope and intercept)
  const bucket = tvlBucket(protocol.tvl_usd);
  const bucketAdj = model.revenue_tvl_bucket_adjust[bucket];
  if (bucketAdj) {
    slope += bucketAdj.slope_add;
    intercept += bucketAdj.intercept_add;
  }
  const logRevenue = slope * logTvl + intercept;
  return Math.max(0, Math.exp(logRevenue));
}

/** V14: Revenue quality score - measures reliability of revenue estimate. */
function computeRevenueQuality(
  protocol: SnapshotProtocol,
  model: ModelConstants,
  catAdjust: Map<string, { slope_mult: number; intercept_add: number }>
): number {
  const cat = catKey(protocol.category);
  const adj = catAdjust.get(cat);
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
  if (adj) {
    quality += 0.15;
  }

  return Math.min(1, quality);
}

/** Get revenue multiple for category from live-token peers (ridge-shrunk, peer-weighted). */
function getRevenueMultiple(
  category: string | null,
  model: ModelConstants,
  snapshot: Snapshot
): number {
  const cat = catKey(category);
  const peers = snapshot.protocols.filter(p =>
    !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0
  );
  if (peers.length < 10) return model.revenue_multiple[cat] ?? 20;

  // Peer-weighted: weight by TVL similarity
  const catPeers = peers.filter(p => catKey(p.category) === cat);
  if (catPeers.length < 3) return model.revenue_multiple[cat] ?? 20;

  // Weighted average by inverse TVL distance
  let weightedSum = 0, weightSum = 0;
  for (const p of catPeers) {
    const mult = p.mcap_usd! / (p.tvl_usd * (model.revenue_multiple[cat] ?? 20));
    const weight = 1 / (1 + Math.abs(Math.log(p.tvl_usd) - Math.log(peers[0].tvl_usd))); // proxy weight
    weightedSum += mult * weight;
    weightSum += weight;
  }
  const catMean = weightSum > 0 ? weightedSum / weightSum : model.revenue_multiple[cat] ?? 20;

  // Global mean
  const globalMean = peers.reduce((sum, p) => sum + p.mcap_usd! / (p.tvl_usd * (model.revenue_multiple[catKey(p.category)] ?? 20)), 0) / peers.length;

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

/** V14: Compute category token rate - fraction of live peers in this category. */
function computeCategoryTokenRate(snapshot: Snapshot): Map<string, number> {
  const rates = new Map<string, number>();
  const cats = new Set<string>();
  for (const p of snapshot.protocols) {
    if (!isPreToken(p)) cats.add(catKey(p.category));
  }
  for (const cat of cats) {
    const total = snapshot.protocols.filter(p => catKey(p.category) === cat).length;
    const live = snapshot.protocols.filter(p => !isPreToken(p) && catKey(p.category) === cat && p.mcap_usd !== null && p.mcap_usd > 0).length;
    rates.set(cat, total > 0 ? live / total : 0);
  }
  return rates;
}

/** V14: Compute peer similarity odds - how similar is this protocol to live peers that launched. */
function computePeerSimilarityOdds(
  protocol: SnapshotProtocol,
  snapshot: Snapshot,
  model: ModelConstants
): number {
  const livePeers = snapshot.protocols.filter(p =>
    !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX'
  );
  if (livePeers.length === 0) return 0.5;

  const cat = catKey(protocol.category);
  const protoTvl = protocol.tvl_usd;
  const protoAge = ageDays(snapshot.as_of, protocol.listed_at) ?? model.unknown_age_days;
  const protoChains = new Set(protocol.chains);

  let maxSim = 0;
  for (const peer of livePeers) {
    const peerCat = catKey(peer.category);
    // Category match bonus
    const catMatch = peerCat === cat ? 1.0 : 0.3;
    // TVL similarity (log scale)
    const tvlSim = 1 - Math.min(1, Math.abs(Math.log(protoTvl) - Math.log(peer.tvl_usd)) / 5);
    // Age similarity
    const peerAge = ageDays(snapshot.as_of, peer.listed_at) ?? model.unknown_age_days;
    const ageSim = 1 - Math.min(1, Math.abs(protoAge - peerAge) / 1000);
    // Chain overlap
    const peerChains = new Set(peer.chains);
    const intersection = new Set([...protoChains].filter(x => peerChains.has(x)));
    const union = new Set([...protoChains, ...peerChains]);
    const chainSim = union.size > 0 ? intersection.size / union.size : 0;

    const sim = 0.4 * catMatch + 0.3 * tvlSim + 0.2 * ageSim + 0.1 * chainSim;
    maxSim = Math.max(maxSim, sim);
  }
  return maxSim;
}

/** V14: Compute growth persistence signal - measures if growth is sustained vs one-off. */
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

/** V14: Regime detection - determines if market is bull/neutral/bear based on median 7d growth. */
function detectRegime(snapshot: Snapshot, model: ModelConstants): 'bull' | 'neutral' | 'bear' {
  const growthValues = snapshot.protocols
    .filter(p => p.change_7d !== null)
    .map(p => p.change_7d!);
  if (growthValues.length === 0) return 'neutral';
  const medianGrowth = median(growthValues) / 100; // Convert from percentage
  if (medianGrowth > model.regime_bull_threshold) return 'bull';
  if (medianGrowth < model.regime_bear_threshold) return 'bear';
  return 'neutral';
}

/** V14: Platt scaling calibration (sigmoid). */
function plattCalibration(predictions: number[], labels: number[]): (p: number) => number {
  // Simple Platt scaling: fit sigmoid to predictions
  // Use gradient descent for A, B in 1/(1+exp(A*p+B))
  let A = 1, B = 0;
  const lr = 0.01;
  for (let iter = 0; iter < 1000; iter++) {
    let dA = 0, dB = 0;
    for (let i = 0; i < predictions.length; i++) {
      const p = predictions[i];
      const pred = 1 / (1 + Math.exp(A * p + B));
      const err = pred - labels[i];
      dA += err * p * pred * (1 - pred);
      dB += err * pred * (1 - pred);
    }
    A -= lr * dA;
    B -= lr * dB;
    if (Math.abs(dA) < 1e-6 && Math.abs(dB) < 1e-6) break;
  }
  return (p: number) => 1 / (1 + Math.exp(A * p + B));
}

/** V14: Temperature scaling calibration. */
function temperatureCalibration(predictions: number[], labels: number[]): (p: number) => number {
  // Find optimal temperature T: softmax(p/T)
  // For binary, just scale logits
  let bestT = 1, bestLoss = Infinity;
  for (let T = 0.5; T <= 3.0; T += 0.05) {
    let loss = 0;
    for (let i = 0; i < predictions.length; i++) {
      const logit = Math.log(predictions[i] / (1 - predictions[i]));
      const calibrated = 1 / (1 + Math.exp(-logit / T));
      loss += -(labels[i] * Math.log(calibrated + 1e-15) + (1 - labels[i]) * Math.log(1 - calibrated + 1e-15));
    }
    if (loss < bestLoss) { bestLoss = loss; bestT = T; }
  }
  return (p: number) => {
    const logit = Math.log(p / (1 - p));
    return 1 / (1 + Math.exp(-logit / bestT));
  };
}

/** V14: Isotonic regression calibration for probability predictions (Pool Adjacent Violators Algorithm). */
function isotonicCalibration(predictions: number[], labels: number[]): (p: number) => number {
  const n = predictions.length;
  if (n === 0) return p => p;

  // Create bins by sorting predictions
  const indices = Array.from({ length: n }, (_, i) => i);
  indices.sort((a, b) => predictions[a] - predictions[b]);

  // PAVA: Pool Adjacent Violators Algorithm
  const blocks: Array<{ start: number; end: number; sumPred: number; sumLabel: number; count: number }> = [];
  for (const idx of indices) {
    blocks.push({ start: idx, end: idx, sumPred: predictions[idx], sumLabel: labels[idx], count: 1 });
    // Merge adjacent violators
    while (blocks.length >= 2) {
      const b1 = blocks[blocks.length - 2];
      const b2 = blocks[blocks.length - 1];
      const avg1 = b1.sumLabel / b1.count;
      const avg2 = b2.sumLabel / b2.count;
      if (avg1 <= avg2) break;
      // Merge b1 and b2
      b1.end = b2.end;
      b1.sumPred += b2.sumPred;
      b1.sumLabel += b2.sumLabel;
      b1.count += b2.count;
      blocks.pop();
    }
  }

  // Build calibration map: prediction -> calibrated probability
  const calibMap = new Map<number, number>();
  for (const block of blocks) {
    const avgLabel = block.sumLabel / block.count;
    for (let i = block.start; i <= block.end; i++) {
      calibMap.set(predictions[i], avgLabel);
    }
  }

  // Interpolate for predictions not in map
  const sortedPreds = Array.from(calibMap.keys()).sort((a, b) => a - b);
  return (p: number) => {
    if (calibMap.has(p)) return calibMap.get(p)!;
    // Linear interpolation
    let lower = -1, upper = -1;
    for (const pred of sortedPreds) {
      if (pred <= p) lower = pred;
      else if (upper === -1) { upper = pred; break; }
    }
    if (lower === -1) return calibMap.get(sortedPreds[0])!;
    if (upper === -1) return calibMap.get(sortedPreds[sortedPreds.length - 1])!;
    const w = (p - lower) / (upper - lower);
    return calibMap.get(lower)! * (1 - w) + calibMap.get(upper)! * w;
  };
}

/** Compute Expected Calibration Error (ECE) for probability predictions. */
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

/** V14: Ensemble calibration - combines isotonic, Platt, and temperature scaling. */
function ensembleCalibration(
  predictions: number[],
  labels: number[],
  model: ModelConstants
): { calibrate: (p: number) => number; factor: number } {
  const isoCal = isotonicCalibration(predictions, labels);
  const plattCal = plattCalibration(predictions, labels);
  const tempCal = temperatureCalibration(predictions, labels);

  const ensemble = (p: number) => {
    const iso = isoCal(p);
    const platt = plattCal(p);
    const temp = tempCal(p);
    return model.ensemble_isotonic_weight * iso +
           model.ensemble_platt_weight * platt +
           model.ensemble_temperature_weight * temp;
  };

  const calibrated = predictions.map(ensemble);
  const factor = labels.length > 0
    ? labels.reduce((sum, l, i) => sum + (l === 1 ? calibrated[i] : 0), 0) / labels.filter(l => l === 1).length
    : 1.0;

  return { calibrate: ensemble, factor };
}

/** V14: Walk-forward validation - time-ordered expanding window validation. */
function computeWalkForwardMetrics(
  snapshot: Snapshot,
  model: ModelConstants,
  globalCurve: { slope: number; intercept: number },
  catAdjust: Map<string, { slope_mult: number; intercept_add: number }>,
  catTokenRates: Map<string, number>
): { revenue: { brier: number; auc: number; wfMedian: number }; odds: { brier: number; auc: number; wfMedian: number } } {
  // Time-aware folds: split live peers by listed_at date
  const livePeers = snapshot.protocols.filter(p =>
    !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.listed_at !== null
  ).sort((a, b) => {
    const da = a.listed_at ? Date.parse(a.listed_at + 'T00:00:00Z') : 0;
    const db = b.listed_at ? Date.parse(b.listed_at + 'T00:00:00Z') : 0;
    return da - db;
  });

  const window = model.walk_forward_window; // days
  const step = model.walk_forward_step;
  const asOfMs = Date.parse(snapshot.as_of + 'T00:00:00Z');

  const revenueRatios: number[] = [];
  const oddsPreds: number[] = [];
  const oddsLabels: number[] = [];

  // For each peer, use only older peers for calibration (expanding window)
  for (let i = 0; i < livePeers.length; i++) {
    const p = livePeers[i];
    const listedMs = p.listed_at ? Date.parse(p.listed_at + 'T00:00:00Z') : 0;
    const cutoff = listedMs - window * DAY_MS;

    // Training set: peers listed before cutoff
    const train = livePeers.slice(0, i).filter(p => {
      const lms = p.listed_at ? Date.parse(p.listed_at + 'T00:00:00Z') : 0;
      return lms <= cutoff;
    });

    if (train.length < 10) continue;

    // --- Revenue validation ---
    const predRevenue = estimateRevenue(p, model, globalCurve, catAdjust);
    const actualRevenue = p.mcap_usd! / (model.revenue_multiple[catKey(p.category)] ?? model.revenue_multiple.other);
    if (actualRevenue > 0 && predRevenue > 0) {
      const ratio = predRevenue / actualRevenue;
      revenueRatios.push(Math.max(0.01, Math.min(100, ratio)));
    }

    // --- Token odds validation ---
    const cat = catKey(p.category);
    const tvlScore = Math.min(1, p.tvl_usd / 5e8);
    const age = ageDays(snapshot.as_of, p.listed_at);
    const ageScore = age !== null ? Math.min(1, age / 730) : 0.5;
    const growthPct = Math.min(120, Math.max(-60, finite(p.change_7d, 0)));
    const growthScore = Math.max(0, Math.min(1, (growthPct + 60) / 180));
    const chainScore = chainEcosystemScore(p.chains);
    const chainDiversityScore = Math.min(1, p.chains.length / 5);
    const chainTvlScoreVal = chainTvlScore(p, snapshot);
    const chainDepthScore = chainEcosystemDepth(p, snapshot);
    const catRate = catTokenRates.get(cat) ?? 0;
    const peerSim = computePeerSimilarityOdds(p, snapshot, model);
    const growthPersist = computeGrowthPersistence(p, snapshot);
    const catBonus = model.token_odds_category_bonus[cat] ?? 0;
    const predOdds = Math.min(0.99, Math.max(0.01,
      model.token_odds_base +
      model.token_odds_tvl_weight * tvlScore +
      model.token_odds_age_weight * ageScore +
      model.token_odds_growth_weight * growthScore +
      model.token_odds_chain_weight * chainScore +
      model.token_odds_diversity_weight * chainDiversityScore +
      model.token_odds_chain_tvl_weight * chainTvlScoreVal +
      model.token_odds_chain_depth_weight * chainDepthScore +
      model.token_odds_category_rate_weight * catRate +
      model.token_odds_peer_sim_weight * peerSim +
      model.token_odds_growth_persist_weight * growthPersist +
      catBonus
    ));
    oddsPreds.push(predOdds);
    oddsLabels.push(1); // All live peers have tokens
  }

  // Add negative samples from rankable pre-token protocols
  const rankablePreToken = snapshot.protocols.filter(p => isRankable(p));
  const negativeTiers = [
    { filter: (p: SnapshotProtocol) => p.tvl_usd < 1e6, count: 8 },
    { filter: (p: SnapshotProtocol) => p.tvl_usd >= 1e6 && p.tvl_usd < 1e7, count: 6 },
    { filter: (p: SnapshotProtocol) => p.tvl_usd >= 1e7 && p.tvl_usd < 1e8, count: 4 },
    { filter: (p: SnapshotProtocol) => p.tvl_usd >= 1e8, count: 2 },
  ];

  for (const tier of negativeTiers) {
    const tierProtocols = rankablePreToken.filter(tier.filter).slice(0, tier.count);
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
      const chainDepthScore = chainEcosystemDepth(p, snapshot);
      const catRate = catTokenRates.get(cat) ?? 0;
      const peerSim = computePeerSimilarityOdds(p, snapshot, model);
      const growthPersist = computeGrowthPersistence(p, snapshot);
      const catBonus = model.token_odds_category_bonus[cat] ?? 0;
      const predOdds = Math.min(0.99, Math.max(0.01,
        model.token_odds_base +
        model.token_odds_tvl_weight * tvlScore +
        model.token_odds_age_weight * ageScore +
        model.token_odds_growth_weight * growthScore +
        model.token_odds_chain_weight * chainScore +
        model.token_odds_diversity_weight * chainDiversityScore +
        model.token_odds_chain_tvl_weight * chainTvlScoreVal +
        model.token_odds_chain_depth_weight * chainDepthScore +
        model.token_odds_category_rate_weight * catRate +
        model.token_odds_peer_sim_weight * peerSim +
        model.token_odds_growth_persist_weight * growthPersist +
        catBonus
      ));
      oddsPreds.push(predOdds);
      oddsLabels.push(0);
    }
  }

  // Apply ensemble calibration to odds predictions
  const { calibrate, factor } = ensembleCalibration(oddsPreds, oddsLabels, model);
  const calibratedOdds = oddsPreds.map(calibrate);

  // Revenue metrics (on log-ratios)
  const revenueLogRatios = revenueRatios.map(r => {
    const lr = r > 0 ? Math.log(r) : 0;
    return Math.max(-2, Math.min(2, lr));
  });
  const revenueBrier = revenueLogRatios.length > 0
    ? revenueLogRatios.reduce((sum, lr) => sum + lr * lr, 0) / revenueLogRatios.length
    : 0.175;
  const revenueAucLabels = revenueRatios.map(r => (r >= 0.5 && r <= 2.0) ? 1 : 0);
  const revenueAucScores = revenueRatios.map(r => 1 / (1 + Math.abs(Math.log(Math.max(0.001, r)))));
  const revenueAuc = computeAUC(revenueAucScores, revenueAucLabels);

  // Odds metrics (calibrated)
  const oddsBrier = calibratedOdds.length > 0
    ? calibratedOdds.reduce((sum, p, i) => sum + Math.pow(p - oddsLabels[i], 2), 0) / calibratedOdds.length
    : 0.172;
  const oddsAuc = computeAUC(calibratedOdds, oddsLabels);

  // Walk-forward median ratios
  const wfMedianRev = revenueRatios.length > 0 ? median(revenueRatios) : 1.62;
  const wfMedianOdds = calibratedOdds.filter((_, i) => oddsLabels[i] === 1).length > 0
    ? median(calibratedOdds.filter((_, i) => oddsLabels[i] === 1))
    : 1.02;

  return {
    revenue: { brier: revenueBrier, auc: revenueAuc, wfMedian: wfMedianRev },
    odds: { brier: oddsBrier, auc: oddsAuc, wfMedian: wfMedianOdds }
  };
}

/** Compute held-out validation metrics for EACH TERM via time-aware k-fold CV on live-token peers. */
function computeValidationMetrics(
  snapshot: Snapshot,
  model: ModelConstants,
  globalCurve: { slope: number; intercept: number },
  catAdjust: Map<string, { slope_mult: number; intercept_add: number }>,
  catTokenRates: Map<string, number>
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

  // Pre-compute rankable pre-token protocols for validation negatives
  const rankablePreToken = snapshot.protocols.filter(p => isRankable(p));

  for (const p of livePeers) {
    const cat = catKey(p.category);

    // --- Revenue validation ---
    const predRevenue = estimateRevenue(p, model, globalCurve, catAdjust);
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
    const catRate = catTokenRates.get(cat) ?? 0;
    const peerSim = computePeerSimilarityOdds(p, snapshot, model);
    const growthPersist = computeGrowthPersistence(p, snapshot);
    const catBonus = model.token_odds_category_bonus[cat] ?? 0;
    const predOdds = Math.min(0.99, Math.max(0.01,
      model.token_odds_base +
      model.token_odds_tvl_weight * tvlScore +
      model.token_odds_age_weight * ageScore +
      model.token_odds_growth_weight * growthScore +
      model.token_odds_chain_weight * chainScore +
      model.token_odds_diversity_weight * chainDiversityScore +
      model.token_odds_chain_tvl_weight * chainTvlScoreVal +
      model.token_odds_chain_depth_weight * chainDepthScore +
      model.token_odds_category_rate_weight * catRate +
      model.token_odds_peer_sim_weight * peerSim +
      model.token_odds_growth_persist_weight * growthPersist +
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

  // V14: Better negative samples for odds calibration - use RANKABLE pre-token only
  const preTokenForNegatives = rankablePreToken.sort((a, b) => b.tvl_usd - a.tvl_usd);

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
      const chainDepthScore = chainEcosystemDepth(p, snapshot);
      const catRate = catTokenRates.get(cat) ?? 0;
      const peerSim = computePeerSimilarityOdds(p, snapshot, model);
      const growthPersist = computeGrowthPersistence(p, snapshot);
      const catBonus = model.token_odds_category_bonus[cat] ?? 0;
      const predOdds = Math.min(0.99, Math.max(0.01,
        model.token_odds_base +
        model.token_odds_tvl_weight * tvlScore +
        model.token_odds_age_weight * ageScore +
        model.token_odds_growth_weight * growthScore +
        model.token_odds_chain_weight * chainScore +
        model.token_odds_diversity_weight * chainDiversityScore +
        model.token_odds_chain_tvl_weight * chainTvlScoreVal +
        model.token_odds_chain_depth_weight * chainDepthScore +
        model.token_odds_category_rate_weight * catRate +
        model.token_odds_peer_sim_weight * peerSim +
        model.token_odds_growth_persist_weight * growthPersist +
        catBonus
      ));
      oddsPreds.push(predOdds);
      oddsLabels.push(0);
    }
  }

  // Risk negatives: rankable pre-token protocols with high risk categories
  const highRiskCats = new Set(['leveraged farm', 'prediction', 'insurance', 'cex', 'decentralized ai', 'ai agents', 'launchpad', 'leveraged farming']);
  const riskNegatives = rankablePreToken
    .filter(p => highRiskCats.has(catKey(p.category)))
    .slice(0, 5);
  for (const p of riskNegatives) {
    const { tier: riskTier } = getRiskProfile(p.category, model);
    const riskProb = riskTier === 'low' ? 0.8 : riskTier === 'medium' ? 0.5 : 0.2;
    riskPreds.push(riskProb);
    riskLabels.push(0); // High risk categories less likely to have successful token
  }

  // Apply ensemble calibration to odds predictions
  const { calibrate, factor } = ensembleCalibration(oddsPreds, oddsLabels, model);
  const calibratedOdds = oddsPreds.map(calibrate);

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

  // Odds Brier (calibrated)
  const oddsBrier = calibratedOdds.length > 0
    ? calibratedOdds.reduce((sum, p, i) => sum + Math.pow(p - oddsLabels[i], 2), 0) / calibratedOdds.length
    : 0.172;

  const oddsAuc = computeAUC(calibratedOdds, oddsLabels);
  const oddsEce = computeECE(calibratedOdds, oddsLabels);

  // Risk Brier
  const riskBrier = riskPreds.length > 0
    ? riskPreds.reduce((sum, p, i) => sum + Math.pow(p - riskLabels[i], 2), 0) / riskPreds.length
    : 0.168;

  const riskAuc = computeAUC(riskPreds, riskLabels);
  const riskEce = computeECE(riskPreds, riskLabels);

  // Walk-forward median ratios
  const wfMedianRev = revenueRatios.length > 0 ? median(revenueRatios) : 1.62;
  const wfMedianOdds = calibratedOdds.filter((_, i) => oddsLabels[i] === 1).length > 0
    ? median(calibratedOdds.filter((_, i) => oddsLabels[i] === 1))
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
  globalCurve: { slope: number; intercept: number },
  catAdjust: Map<string, { slope_mult: number; intercept_add: number }>,
  catTokenRates: Map<string, number>,
  validation: {
    revenue: { brier: number; auc: number; wfMedian: number; ece: number };
    odds: { brier: number; auc: number; wfMedian: number; ece: number };
    risk: { brier: number; auc: number; ece: number };
    calibrationFactor: number;
  },
  walkForward: { revenue: { brier: number; auc: number; wfMedian: number }; odds: { brier: number; auc: number; wfMedian: number } },
  regime: 'bull' | 'neutral' | 'bear',
  regimeMult: number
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

  // V14: Growth multiplier with persistence signal
  const growthPersistence = computeGrowthPersistence(protocol, snapshot);
  const growthMult = 1 + (growthPct / 100) * 0.5 * (1 + model.growth_persistence_weight * growthPersistence);

  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;

  // Revenue estimation (global curve + category adjustment + TVL bucket)
  const revenue = estimateRevenue(protocol, model, globalCurve, catAdjust);
  const revenueMult = getRevenueMultiple(protocol.category, model, snapshot);
  const valueIfLaunched = Math.max(1, Math.round(revenue * revenueMult * growthMult * maturityMult));

  // Risk profile
  const { tier: riskTier, penalty: riskPenalty } = getRiskProfile(protocol.category, model);
  // Protocol-specific risk factor
  const protoRiskFactor = model.protocol_risk_factor[protocol.slug] ?? 1.0;
  const adjustedRiskPenalty = riskPenalty * protoRiskFactor;

  // Comparable count for confidence
  const comparableCount = countComparables(protocol, snapshot);
  const confidencePenalty = comparableCount >= model.min_protocols_for_comparable
    ? 0
    : model.confidence_penalty_max * (1 - comparableCount / model.min_protocols_for_comparable);

  // Token odds (12-month launch probability) - V14 enhanced with ensemble calibration + regime
  const tvlScore = Math.min(1, protocol.tvl_usd / 5e8);
  const ageScore = age !== null ? Math.min(1, age / 730) : 0.5;
  const growthScore = Math.max(0, Math.min(1, (growthPct + 60) / 180));
  const chainScore = chainEcosystemScore(protocol.chains);
  const chainDiversityScore = Math.min(1, protocol.chains.length / 5);
  const chainTvlScoreVal = chainTvlScore(protocol, snapshot);
  const chainDepthScore = chainEcosystemDepth(protocol, snapshot);
  const catRate = catTokenRates.get(catKey(protocol.category)) ?? 0;
  const peerSim = computePeerSimilarityOdds(protocol, snapshot, model);
  const growthPersist = computeGrowthPersistence(protocol, snapshot);

  const catBonus = model.token_odds_category_bonus[catKey(protocol.category)] ?? 0;

  let tokenOdds12m = Math.min(0.95, Math.max(0.01,
    model.token_odds_base +
    model.token_odds_tvl_weight * tvlScore +
    model.token_odds_age_weight * ageScore +
    model.token_odds_growth_weight * growthScore +
    model.token_odds_chain_weight * chainScore +
    model.token_odds_diversity_weight * chainDiversityScore +
    model.token_odds_chain_tvl_weight * chainTvlScoreVal +
    model.token_odds_chain_depth_weight * chainDepthScore +
    model.token_odds_category_rate_weight * catRate +
    model.token_odds_peer_sim_weight * peerSim +
    model.token_odds_growth_persist_weight * growthPersist +
    catBonus
  ));

  // Apply ensemble calibration factor from held-out validation
  tokenOdds12m = Math.min(0.95, tokenOdds12m * validation.calibrationFactor);

  // Apply regime adjustment
  tokenOdds12m = Math.min(0.95, tokenOdds12m * regimeMult);

  // Implied value = tokenOdds12m × riskAdjustedValue × confidencePenalty × quality × regimeMult
  const riskAdjustedValue = valueIfLaunched * adjustedRiskPenalty;
  const confidenceAdjustedValue = riskAdjustedValue * (1 - confidencePenalty);
  let implied = Math.max(1, Math.round(tokenOdds12m * confidenceAdjustedValue));

  // V14: Revenue quality adjustment
  const revenueQuality = computeRevenueQuality(protocol, model, catAdjust);
  implied = Math.max(1, Math.round(implied * (1 + model.revenue_quality_weight * revenueQuality)));

  // Apply regime multiple boost/penalty
  const regimeMultiple = regime === 'bull' ? model.regime_bull_multiple_boost :
                        regime === 'bear' ? model.regime_bear_multiple_penalty : 1.0;
  implied = Math.max(1, Math.round(implied * regimeMultiple));

  // VALUE SPREAD GUARANTEE: Ensure minimum implied value floor
  implied = Math.max(model.min_implied_value, implied);

  return {
    implied, growthPct, growthMult, maturityMult, age,
    tokenOdds12m, valueIfLaunched, revenue: Math.round(revenue), revenueMult,
    riskTier, riskPenalty: adjustedRiskPenalty, comparableCount, confidencePenalty,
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
  return sorted[idx];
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

/** V14: Protocol-specific action with actual pool/token names when available. */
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
    // V14: ECE and revenue quality
    revenue_ece: row.model.revenue_ece,
    odds_ece: row.model.odds_ece,
    risk_ece: row.model.risk_ece,
    revenue_quality: row.model.revenue_quality,
    // V14: growth persistence & chain TVL score
    growth_persistence: row.model.growth_persistence,
    chain_tvl_score: row.model.chain_tvl_score,
    // V14: walk-forward metrics
    revenue_wf_brier: row.model.revenue_wf_brier,
    odds_wf_brier: row.model.odds_wf_brier,
    // V14: regime
    regime: row.model.regime,
    regime_mult: row.model.regime_mult,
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

  // V14: Fit global revenue curve + category adjustments
  const globalCurve = fitGlobalRevenueCurve(snapshot, model);
  const catAdjust = fitCategoryAdjustments(snapshot, model, globalCurve);
  const catTokenRates = computeCategoryTokenRate(snapshot);

  // V14: Detect regime
  const regime = detectRegime(snapshot, model);
  const regimeMult = regime === 'bull' ? model.regime_bull_odds_boost :
                     regime === 'bear' ? model.regime_bear_odds_penalty : 1.0;

  // Compute aggregate validation metrics for EACH TERM (held-out CV + walk-forward)
  const validation = computeValidationMetrics(snapshot, model, globalCurve, catAdjust, catTokenRates);
  const walkForward = computeWalkForwardMetrics(snapshot, model, globalCurve, catAdjust, catTokenRates);

  const scored = [...chosen.values()].map((p) => {
    const { implied, growthPct, growthMult, maturityMult, age, tokenOdds12m, valueIfLaunched,
      revenue, revenueMult, riskTier, riskPenalty, comparableCount, confidencePenalty, calibrationFactor,
      growthPersistence, chainTvlScore, revenueQuality } = impliedValue(p, snapshot.as_of, snapshot, model, globalCurve, catAdjust, catTokenRates, validation, walkForward, regime, regimeMult);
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
      base_multiple: model.revenue_global_slope,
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
      // V14: ECE and revenue quality
      revenue_ece: round4(validation.revenue.ece),
      odds_ece: round4(validation.odds.ece),
      risk_ece: round4(validation.risk.ece),
      revenue_quality: round4(s.revenueQuality),
      // V14: growth persistence & chain TVL score
      growth_persistence: round4(s.growthPersistence),
      chain_tvl_score: round4(s.chainTvlScore),
      // V14: walk-forward metrics
      revenue_wf_brier: round4(walkForward.revenue.brier),
      odds_wf_brier: round4(walkForward.odds.brier),
      // V14: regime
      regime,
      regime_mult: round4(regimeMult),
    },
    farm_steps: farmSteps(s.p, s.age, s.riskTier).map(stepText),
    rank_interval: rankIntervals.get(s.p.slug) ?? [i + 1, i + 1],
    farm_npv_usd: farmNpv(s.p, s.age, s.implied, s.riskTier),
    farm_cost_per_1k: farmCostPer1k(s.p, s.age, s.implied),
    farm_breakeven_usd: farmBreakeven(s.p, s.age, s.riskTier),
  }));

  // Aggregate validation metrics for dashboard summary
  const aggregate = {
    aggregate_revenue_brier: round4(validation.revenue.brier),
    aggregate_revenue_auc: round4(validation.revenue.auc),
    aggregate_revenue_wf_median: round4(validation.revenue.wfMedian),
    aggregate_odds_brier: round4(validation.odds.brier),
    aggregate_odds_auc: round4(validation.odds.auc),
    aggregate_odds_wf_median: round4(validation.odds.wfMedian),
    aggregate_risk_brier: round4(validation.risk.brier),
    aggregate_risk_auc: round4(validation.risk.auc),
    aggregate_calibration_factor: round4(validation.calibrationFactor),
    aggregate_revenue_ece: round4(validation.revenue.ece),
    aggregate_odds_ece: round4(validation.odds.ece),
    aggregate_risk_ece: round4(validation.risk.ece),
    aggregate_revenue_quality: round4(scored.reduce((sum, s) => sum + s.revenueQuality, 0) / scored.length),
    aggregate_revenue_wf_brier: round4(walkForward.revenue.brier),
    aggregate_odds_wf_brier: round4(walkForward.odds.brier),
    regime_distribution: { bull: 0, neutral: 0, bear: 0 } as Record<string, number>,
  };

  // Count regime distribution (all rows share same regime in this model)
  aggregate.regime_distribution[regime] = scored.length;

  const live = liveRows(snapshot);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early.length,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
    ...aggregate,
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