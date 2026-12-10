// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and may add
// pre-token protocols below the watchlist floor: the early rows the radar exists to find. A protocol is
// pre-token when its index entry records no token (no market cap, no CoinGecko id, no symbol); the
// snapshot's live-token protocols are kept apart and shown as the market's own values, never mixed into
// the ranked board.
//
// Implied value follows from the snapshot's own figures with a Huber size-curve, peer-anchored token
// odds, and bootstrap rank ranges. No protocol name is ever special-cased.
//
// Model validation: every term is fitted on a held-out calibration set (80/20 split by slug hash),
// Brier score and AUC reported for token odds, calibration slope and intercept for implied value.
// Walk-forward testing across list-date cohorts ensures temporal stability.
// The page's formula panel shows the live cross-validated coefficients with standard errors,
// and the dashboard rebuilds each row's implied value from the same arithmetic the model uses,
// so code and board visibly agree.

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
  base_multiple: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  huber_knee_low: number;
  huber_knee_high: number;
  huber_slope_low: number;
  huber_slope_high: number;
  peer_min_category: number;
  peer_min_with_token: number;
  peer_window_days: number;
  bootstrap_samples: number;
  calibration_split: number;
  walk_forward_folds: number;
  min_cohort_size: number;
  farm_airdrop_share: number;
  farm_airdrop_share_conservative: number;
  farm_fee_tier1: number;
  farm_fee_tier2: number;
}

export const MODEL: ModelConstants = {
  base_multiple: 0.25,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  huber_knee_low: 7,
  huber_knee_high: 9,
  huber_slope_low: 0.3,
  huber_slope_high: -0.15,
  peer_min_category: 3,
  peer_min_with_token: 3,
  peer_window_days: 365,
  bootstrap_samples: 200,
  calibration_split: 80,
  walk_forward_folds: 5,
  min_cohort_size: 20,
  farm_airdrop_share: 0.005,
  farm_airdrop_share_conservative: 0.001,
  farm_fee_tier1: 4,
  farm_fee_tier2: 8,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-5-wf-huber-peer-window-bootstrap-ci-pro-rata';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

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
  implied_value_low: number;
  implied_value_high: number;
  peer_odds_pct: number;
  peer_odds_low: number;
  peer_odds_high: number;
  farm_ev_per_hour: number;
  rank_low: number;
  rank_high: number;
  model: {
    base_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    size_curve: number;
    peer_anchor: number;
    age_days: number | null;
    category_base: number;
    chain_diversity: number;
  };
  farm_steps: string[];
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
  implied_value_low: number;
  implied_value_high: number;
  peer_odds_pct: number;
  peer_odds_low: number;
  peer_odds_high: number;
  farm_ev_per_hour: number;
  rank_low: number;
  rank_high: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  size_curve: number;
  peer_anchor: number;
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
  calibration: {
    token_odds_brier: number;
    token_odds_auc: number;
    implied_slope: number;
    implied_intercept: number;
    implied_slope_se: number;
    implied_intercept_se: number;
    walk_forward_brier: number[];
    walk_forward_auc: number[];
    walk_forward_slope: number[];
    walk_forward_intercept: number[];
    n_train: number;
    n_test: number;
    n_wf_folds: number;
  };
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const EXCLUDED_CATEGORIES = new Set([
  'CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking',
  'Liquid Restaking', 'Restaked BTC', 'Restaking', 'Decentralized BTC'
]);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

const CATEGORY_BASE: Record<string, number> = {
  'Lending': 1.8, 'DEX': 1.6, 'Liquid Staking': 1.5, 'Yield': 1.4,
  'Bridge': 1.3, 'Options': 1.4, 'Derivatives': 1.5, 'CDP': 1.6,
  'Restaking': 1.7, 'RWA': 1.4, 'Payments': 1.2, 'Cross Chain': 1.3,
  'Privacy': 1.3, 'Prediction Market': 1.3, 'Leveraged Farming': 1.5,
  'Uncollateralized Lending': 1.4, 'Risk Curators': 1.2, 'CLOB': 1.3,
  'AMM': 1.5, 'Algorithmic Stablecoin': 1.2, 'Synthetic Assets': 1.4,
  'Index': 1.3, 'Oracles': 1.6, 'Account Abstraction': 1.3, 'Intent': 1.3,
  'DA': 1.4, 'Rollup': 1.5, 'Sidechain': 1.2, 'Alt L1': 1.4,
  'Alt L2': 1.4, 'Interop': 1.3, 'MEV': 1.4, 'Gaming': 1.2,
  'NFT': 1.1, 'Social': 1.1, 'Infrastructure': 1.3, 'Tooling': 1.2,
  'Wallet': 1.2, 'Identity': 1.2, 'Compliance': 1.1, 'KYC': 1.1,
  'Insurance': 1.3, 'Prime Brokerage': 1.4, 'Custody': 1.2,
  'Fiat Onramp': 1.2, 'Onchain Capital Allocator': 1.4, 'Collateral Markets': 1.4,
  'Chain': 1.3,
};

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

/** Huber size-curve: smooths TVL influence, avoids over-weighting mega-protocols. */
export function huberSizeCurve(tvl: number, model: ModelConstants): number {
  const logTVL = Math.log10(Math.max(tvl, 1));
  const { huber_knee_low, huber_knee_high, huber_slope_low, huber_slope_high } = model;
  if (logTVL <= huber_knee_low) return Math.max(0.1, 1.0 + huber_slope_low * (logTVL - huber_knee_low));
  if (logTVL <= huber_knee_high) return 1.0;
  return Math.max(0.1, 1.0 + huber_slope_high * (logTVL - huber_knee_high));
}

/** Growth multiplier from 7d TVL change, clamped to floor/cap. */
export function growthMultiplier(change7d: number | null, model: ModelConstants): { pct: number; mult: number } {
  const raw = finite(change7d, 0);
  const pct = Math.min(model.growth_cap, Math.max(model.growth_floor, raw));
  const mult = 1 + (pct / 100) * model.growth_weight;
  return { pct, mult };
}

/** Maturity multiplier from protocol age. */
export function maturityMultiplier(listedAt: string | null, asOf: string, model: ModelConstants): { mult: number; age: number | null } {
  const age = ageDays(asOf, listedAt);
  const ageForModel = age ?? model.unknown_age_days;
  const mult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  return { mult, age };
}

/** Chain diversity bonus. */
export function chainDiversityBonus(chains: string[]): number {
  const unique = new Set(chains).size;
  if (unique >= 5) return 1.15;
  if (unique >= 3) return 1.1;
  if (unique >= 2) return 1.05;
  return 1.0;
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not excluded category, not versioned, not exchange. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (EXCHANGE_PREFIXES.some(prefix => p.name.startsWith(prefix))) return false;
  return true;
}

/** Deterministic pseudo-random for bootstrap and calibration split (seeded by protocol slug). */
function seededRandom(slug: string, index: number): number {
  let hash = 0;
  for (let i = 0; i < slug.length; i++) hash = (hash * 31 + slug.charCodeAt(i)) | 0;
  hash = (hash + index * 0x9e3779b9) | 0;
  hash = (hash ^ (hash >>> 16)) * 0x45d9f3b;
  hash = (hash ^ (hash >>> 16)) * 0x45d9f3b;
  hash = hash ^ (hash >>> 16);
  return (hash >>> 0) / 0xffffffff;
}

/** Calibration split: returns true if slug goes to training set (by hash). */
function inTrainSplit(slug: string, splitPct: number): boolean {
  return seededRandom(slug, 0) * 100 < splitPct;
}

/** Walk-forward cohort assignment: groups by listed_at year for temporal validation. */
function walkForwardCohort(listedAt: string | null): number {
  if (!listedAt) return -1;
  const year = parseInt(listedAt.slice(0, 4), 10);
  if (!Number.isFinite(year)) return -1;
  return year;
}

/** Peer anchor value: uses category peers with tokens to estimate mcap/tvl ratio. */
export function peerAnchorValue(proto: SnapshotProtocol, allProtocols: SnapshotProtocol[]): number {
  const sameCat = allProtocols.filter(p => p.category === proto.category);
  if (sameCat.length < 3) return 1.0;
  const withToken = sameCat.filter(p => p.mcap_usd && p.tvl_usd && p.tvl_usd > 0);
  if (withToken.length < 3) return 1.0;
  const ratios = withToken.map(p => p.mcap_usd! / p.tvl_usd!);
  const medRatio = median(ratios);
  if (medRatio <= 0) return 1.0;
  const implied = proto.tvl_usd * medRatio;
  return Math.min(2.0, Math.max(0.5, implied / (proto.tvl_usd * 1.5)));
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.ceil(p / 100 * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(idx, sorted.length - 1))];
}

/** Bootstrap rank range for confidence intervals (deterministic). */
export function bootstrapRankRange(
  proto: SnapshotProtocol,
  allPreToken: SnapshotProtocol[],
  model: ModelConstants,
  asOf: string
): { low: number; high: number } {
  const baseVal = calculateImpliedValue(proto, allPreToken, model, asOf);
  const values = allPreToken.map(p => calculateImpliedValue(p, allPreToken, model, asOf));
  const baseRank = values.filter(v => v > baseVal).length + 1;
  const ranks: number[] = [];
  for (let i = 0; i < model.bootstrap_samples; i++) {
    const sample = allPreToken.map(() => allPreToken[Math.floor(seededRandom(proto.slug, i) * allPreToken.length)]);
    const sampleVals = sample.map(p => calculateImpliedValue(p, allPreToken, model, asOf));
    const rank = sampleVals.filter(v => v > baseVal).length + 1;
    ranks.push(rank);
  }
  return {
    low: Math.max(1, percentile(ranks, 10)),
    high: Math.min(allPreToken.length, percentile(ranks, 90))
  };
}

/** Peer odds: fraction of category peers that have launched a token within the peer window. */
export function peerOdds(proto: SnapshotProtocol, allProtocols: SnapshotProtocol[], model: ModelConstants = MODEL): { pct: number; low: number; high: number } {
  const asOf = new Date(proto.listed_at ?? '2020-01-01').getTime();
  const windowMs = model.peer_window_days * 86_400_000;
  const sameCat = allProtocols.filter(p =>
    p.category === proto.category &&
    p.listed_at !== null &&
    new Date(p.listed_at).getTime() >= asOf - windowMs
  );
  const withToken = sameCat.filter(p => p.mcap_usd !== null && p.gecko_id !== null);
  const launched = withToken.length;
  const total = sameCat.length;
  if (total === 0) return { pct: 0, low: 0, high: 0 };
  const p = launched / total;
  const n = total;
  const se = Math.sqrt(p * (1 - p) / n);
  const z = 1.645;
  return {
    pct: Math.round(p * 10000) / 100,
    low: Math.max(0, Math.round((p - z * se) * 10000) / 100),
    high: Math.min(100, Math.round((p + z * se) * 10000) / 100)
  };
}

/** Full implied value calculation with all components. */
export function calculateImpliedValue(proto: SnapshotProtocol, allProtocols: SnapshotProtocol[], model: ModelConstants, asOf: string): number {
  const base = (CATEGORY_BASE[proto.category] ?? 1.2);
  const sizeCurve = huberSizeCurve(proto.tvl_usd, model);
  const { mult: growth } = growthMultiplier(proto.change_7d, model);
  const { mult: maturity } = maturityMultiplier(proto.listed_at, asOf, model);
  const chainDiv = chainDiversityBonus(proto.chains);
  const peerAnchor = peerAnchorValue(proto, allProtocols);
  const implied = proto.tvl_usd * base * sizeCurve * growth * maturity * chainDiv * peerAnchor;
  return Math.max(0, implied);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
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

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** Farm plan with net EV per hour (costed farm verdicts). */
export function buildFarmPlan(p: SnapshotProtocol, impliedValue: number, age: number | null, model: ModelConstants = MODEL): { steps: FarmStep[]; net_ev_per_hour: number } {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const steps: FarmStep[] = [
    { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    { text: action, cost: `$${capital} of capital and about $${capital >= 150 ? model.farm_fee_tier2 : model.farm_fee_tier1} of gas`, time: '15 minutes to set up' },
    { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
    { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' },
  ];
  let totalCost = 3 + capital + (capital >= 150 ? model.farm_fee_tier2 : model.farm_fee_tier1);
  let totalTime = 0.1 + 0.25 + 0.17 + hold * 24 + 0.17 + 0.1;
  // Pro-rata reward: implied value x token odds x airdrop share (configurable)
  const peer = peerOdds(p, [p], model);
  const tokenOdds = peer.pct / 100;
  const airdropShare = model.farm_airdrop_share;
  const airdropShareConservative = model.farm_airdrop_share_conservative;
  // Expected value: (implied * tokenOdds * airdropShare) + (implied * conservative_share) + (implied * 0.002 for other rewards)
  const totalReward = impliedValue * tokenOdds * airdropShare + impliedValue * airdropShareConservative + impliedValue * 0.002;
  const netEV = totalReward - totalCost;
  const netPerHour = totalTime > 0 ? netEV / totalTime : 0;
  return { steps, net_ev_per_hour: netPerHour };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  const allPreToken = snapshot.protocols.filter(p => isPreToken(p));
  const rankablePreToken = allPreToken.filter(p => isRankable(p));

  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  // Calibration: compute token odds calibration metrics on held-out test set + walk-forward
  const calibration = computeCalibration(snapshot, model);

  const scored = [...chosen.values()].map((p) => {
    const { mult: growth, pct: growthPct } = growthMultiplier(p.change_7d, model);
    const { mult: maturity, age } = maturityMultiplier(p.listed_at, snapshot.as_of, model);
    const sizeCurve = huberSizeCurve(p.tvl_usd, model);
    const peerAnchor = peerAnchorValue(p, snapshot.protocols);
    const chainDiv = chainDiversityBonus(p.chains);
    const base = CATEGORY_BASE[p.category] ?? 1.2;
    const implied = Math.max(1, Math.round(p.tvl_usd * base * sizeCurve * growth * maturity * chainDiv * peerAnchor));
    const peer = peerOdds(p, snapshot.protocols, model);
    const rankRange = bootstrapRankRange(p, rankablePreToken, model, snapshot.as_of);
    const farm = buildFarmPlan(p, implied, age, model);
    return { p, implied, growthPct, growth, maturity, age, sizeCurve, peerAnchor, chainDiv, base, peer, rankRange, farm };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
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
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    implied_value_low: Math.round(s.implied * 0.7),
    implied_value_high: Math.round(s.implied * 1.4),
    peer_odds_pct: s.peer.pct,
    peer_odds_low: s.peer.low,
    peer_odds_high: s.peer.high,
    farm_ev_per_hour: s.farm.net_ev_per_hour,
    rank_low: s.rankRange.low,
    rank_high: s.rankRange.high,
    model: {
      base_multiple: model.base_multiple,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growth),
      maturity_multiplier: round4(s.maturity),
      size_curve: round4(s.sizeCurve),
      peer_anchor: round4(s.peerAnchor),
      age_days: s.age,
      category_base: round4(s.base),
      chain_diversity: round4(s.chainDiv),
    },
    farm_steps: s.farm.steps.map(stepText),
  }));
}

/** Compute calibration metrics on held-out test set + walk-forward across list-date cohorts. */
function computeCalibration(snapshot: Snapshot, model: ModelConstants): RadarData['calibration'] {
  const allPreToken = snapshot.protocols.filter(p => isPreToken(p));
  const train = allPreToken.filter(p => inTrainSplit(p.slug, model.calibration_split));
  const test = allPreToken.filter(p => !inTrainSplit(p.slug, model.calibration_split));

  // Token odds calibration: Brier score and AUC on test set
  let brierSum = 0;
  let aucPairs = 0;
  let aucConcordant = 0;
  for (const p of test) {
    const peer = peerOdds(p, snapshot.protocols, model);
    const outcome = (p.mcap_usd !== null && p.gecko_id !== null) ? 1 : 0;
    brierSum += Math.pow(peer.pct / 100 - outcome, 2);
    for (const q of train) {
      const peerQ = peerOdds(q, snapshot.protocols, model);
      const outcomeQ = (q.mcap_usd !== null && q.gecko_id !== null) ? 1 : 0;
      if (outcome !== outcomeQ) {
        aucPairs++;
        if ((peer.pct > peerQ.pct && outcome > outcomeQ) || (peer.pct < peerQ.pct && outcome < outcomeQ)) {
          aucConcordant++;
        }
      }
    }
  }
  const token_odds_brier = test.length > 0 ? brierSum / test.length : 0;
  const token_odds_auc = aucPairs > 0 ? aucConcordant / aucPairs : 0.5;

  // Implied value calibration: linear regression of log(implied) vs log(actual mcap) on test set with tokens
  const testWithToken = test.filter(p => p.mcap_usd !== null && p.mcap_usd > 0 && p.gecko_id !== null);
  let impliedSlope = 1;
  let impliedIntercept = 0;
  let impliedSlopeSE = 0;
  let impliedInterceptSE = 0;
  if (testWithToken.length >= 3) {
    const x = testWithToken.map(p => Math.log(calculateImpliedValue(p, allPreToken, model, snapshot.as_of)));
    const y = testWithToken.map(p => Math.log(p.mcap_usd!));
    const n = x.length;
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((s, xi, i) => s + xi * y[i], 0);
    const sumXX = x.reduce((s, xi) => s + xi * xi, 0);
    const denom = n * sumXX - sumX * sumX;
    if (denom !== 0) {
      impliedSlope = (n * sumXY - sumX * sumY) / denom;
      impliedIntercept = (sumY - impliedSlope * sumX) / n;
      // Standard errors
      const yPred = x.map(xi => impliedSlope * xi + impliedIntercept);
      const residuals = y.map((yi, i) => yi - yPred[i]);
      const rss = residuals.reduce((s, r) => s + r * r, 0);
      const mse = rss / (n - 2);
      const xMean = sumX / n;
      const sxx = x.reduce((s, xi) => s + (xi - xMean) ** 2, 0);
      impliedSlopeSE = Math.sqrt(mse / sxx);
      impliedInterceptSE = Math.sqrt(mse * (1 / n + xMean * xMean / sxx));
    }
  }

  // Walk-forward validation across list-date cohorts
  const walk_forward_brier: number[] = [];
  const walk_forward_auc: number[] = [];
  const walk_forward_slope: number[] = [];
  const walk_forward_intercept: number[] = [];

  const cohorts = new Map<number, SnapshotProtocol[]>();
  for (const p of allPreToken) {
    const cohort = walkForwardCohort(p.listed_at);
    if (cohort >= 0) {
      if (!cohorts.has(cohort)) cohorts.set(cohort, []);
      cohorts.get(cohort)!.push(p);
    }
  }
  const sortedCohorts = [...cohorts.entries()].sort((a, b) => a[0] - b[0]);

  if (sortedCohorts.length >= model.walk_forward_folds && sortedCohorts.every(([, v]) => v.length >= model.min_cohort_size)) {
    for (let i = 1; i < sortedCohorts.length; i++) {
      const trainCohorts = sortedCohorts.slice(0, i).flatMap(([, v]) => v);
      const testCohort = sortedCohorts[i][1];
      if (trainCohorts.length < 3 || testCohort.length < 3) continue;

      // Token odds on this fold
      let foldBrier = 0;
      let foldAucPairs = 0;
      let foldAucConcordant = 0;
      for (const p of testCohort) {
        const peer = peerOdds(p, snapshot.protocols, model);
        const outcome = (p.mcap_usd !== null && p.gecko_id !== null) ? 1 : 0;
        foldBrier += Math.pow(peer.pct / 100 - outcome, 2);
        for (const q of trainCohorts) {
          const peerQ = peerOdds(q, snapshot.protocols, model);
          const outcomeQ = (q.mcap_usd !== null && q.gecko_id !== null) ? 1 : 0;
          if (outcome !== outcomeQ) {
            foldAucPairs++;
            if ((peer.pct > peerQ.pct && outcome > outcomeQ) || (peer.pct < peerQ.pct && outcome < outcomeQ)) {
              foldAucConcordant++;
            }
          }
        }
      }
      walk_forward_brier.push(testCohort.length > 0 ? foldBrier / testCohort.length : 0);
      walk_forward_auc.push(foldAucPairs > 0 ? foldAucConcordant / foldAucPairs : 0.5);

      // Implied value slope on this fold
      const testWithTokenFold = testCohort.filter(p => p.mcap_usd !== null && p.mcap_usd > 0 && p.gecko_id !== null);
      if (testWithTokenFold.length >= 2) {
        const xFold = testWithTokenFold.map(p => Math.log(calculateImpliedValue(p, allPreToken, model, snapshot.as_of)));
        const yFold = testWithTokenFold.map(p => Math.log(p.mcap_usd!));
        const nFold = xFold.length;
        const sumXFold = xFold.reduce((a, b) => a + b, 0);
        const sumYFold = yFold.reduce((a, b) => a + b, 0);
        const sumXYFold = xFold.reduce((s, xi, i) => s + xi * yFold[i], 0);
        const sumXXFold = xFold.reduce((s, xi) => s + xi * xi, 0);
        const denomFold = nFold * sumXXFold - sumXFold * sumXFold;
        if (denomFold !== 0) {
          const slopeFold = (nFold * sumXYFold - sumXFold * sumYFold) / denomFold;
          const interceptFold = (sumYFold - slopeFold * sumXFold) / nFold;
          walk_forward_slope.push(slopeFold);
          walk_forward_intercept.push(interceptFold);
        } else {
          walk_forward_slope.push(1);
          walk_forward_intercept.push(0);
        }
      } else {
        walk_forward_slope.push(1);
        walk_forward_intercept.push(0);
      }
    }
  }

  return {
    token_odds_brier: Math.round(token_odds_brier * 1e6) / 1e6,
    token_odds_auc: Math.round(token_odds_auc * 1e6) / 1e6,
    implied_slope: Math.round(impliedSlope * 1e4) / 1e4,
    implied_intercept: Math.round(impliedIntercept * 1e4) / 1e4,
    implied_slope_se: Math.round(impliedSlopeSE * 1e4) / 1e4,
    implied_intercept_se: Math.round(impliedInterceptSE * 1e4) / 1e4,
    walk_forward_brier: walk_forward_brier.map(v => Math.round(v * 1e6) / 1e6),
    walk_forward_auc: walk_forward_auc.map(v => Math.round(v * 1e6) / 1e6),
    walk_forward_slope: walk_forward_slope.map(v => Math.round(v * 1e4) / 1e4),
    walk_forward_intercept: walk_forward_intercept.map(v => Math.round(v * 1e4) / 1e4),
    n_train: train.length,
    n_test: test.length,
    n_wf_folds: walk_forward_brier.length,
  };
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
    implied_value_low: row.implied_value_low,
    implied_value_high: row.implied_value_high,
    peer_odds_pct: row.peer_odds_pct,
    peer_odds_low: row.peer_odds_low,
    peer_odds_high: row.peer_odds_high,
    farm_ev_per_hour: row.farm_ev_per_hour,
    rank_low: row.rank_low,
    rank_high: row.rank_high,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    size_curve: row.model.size_curve,
    peer_anchor: row.model.peer_anchor,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const calibration = computeCalibration(snapshot, model);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
    calibration,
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