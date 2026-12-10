import { Snapshot, Protocol } from "../vendor/makefun-board.js";

export interface FarmPlan {
  steps: FarmStep[];
  net_ev_per_hour: number;
  total_cost_usd: number;
  total_time_hours: number;
  verdict: "profitable" | "marginal" | "avoid";
}

export interface FarmStep {
  action: string;
  protocol: string;
  cost_usd: number;
  time_hours: number;
  expected_reward_usd: number;
  confidence: number;
}

export interface ValueComponents {
  size_curve: number;
  growth: number;
  maturity: number;
  category_base: number;
  chain_diversity: number;
  peer_anchor: number;
}

export interface BoardRow {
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
  farm_steps: string[];
}

export interface DetailView {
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

export interface EvidenceItem {
  label: string;
  value: string;
  source: string;
}

const CATEGORY_BASE: Record<string, number> = {
  "Lending": 1.8,
  "DEX": 1.6,
  "Liquid Staking": 1.5,
  "Yield": 1.4,
  "Bridge": 1.3,
  "Options": 1.4,
  "Derivatives": 1.5,
  "CDP": 1.6,
  "Restaking": 1.7,
  "RWA": 1.4,
  "Payments": 1.2,
  "Cross Chain": 1.3,
  "Privacy": 1.3,
  "Prediction Market": 1.3,
  "Leveraged Farming": 1.5,
  "Uncollateralized Lending": 1.4,
  "Risk Curators": 1.2,
  "CLOB": 1.3,
  "AMM": 1.5,
  "Algorithmic Stablecoin": 1.2,
  "Synthetic Assets": 1.4,
  "Index": 1.3,
  "Oracles": 1.6,
  "Account Abstraction": 1.3,
  "Intent": 1.3,
  "DA": 1.4,
  "Rollup": 1.5,
  "Sidechain": 1.2,
  "Alt L1": 1.4,
  "Alt L2": 1.4,
  "Interop": 1.3,
  "MEV": 1.4,
  "Gaming": 1.2,
  "NFT": 1.1,
  "Social": 1.1,
  "Infrastructure": 1.3,
  "Tooling": 1.2,
  "Wallet": 1.2,
  "Identity": 1.2,
  "Compliance": 1.1,
  "KYC": 1.1,
  "Insurance": 1.3,
  "Prime Brokerage": 1.4,
  "Custody": 1.2,
  "Fiat Onramp": 1.2,
  "Bridge": 1.3,
  "Cross-Chain": 1.3,
};

const EXCLUDED_CATEGORIES = new Set([
  "CEX", "Bridge", "Canonical Bridge", "Liquid Staking", 
  "Liquid Restaking", "Restaked BTC"
]);

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCHANGE_PREFIXES = ["Binance", "Coinbase", "Bybit", "Kraken", "Bitget", "OKX", "Bitfinex", "Gemini"];

function isPreToken(p: Protocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && (p.symbol === null || p.symbol === "");
}

function isRankable(p: Protocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (EXCHANGE_PREFIXES.some(prefix => p.name.startsWith(prefix))) return false;
  return true;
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

function huberSizeCurve(tvl: number): number {
  const logTVL = Math.log10(Math.max(tvl, 1));
  if (logTVL <= 7) return 1.0 + 0.3 * (logTVL - 7);
  if (logTVL <= 9) return 1.0;
  return 1.0 - 0.15 * (logTVL - 9);
}

function growthMultiplier(change7d: number): number {
  if (change7d > 100) return 1.5;
  if (change7d > 50) return 1.3;
  if (change7d > 20) return 1.15;
  if (change7d > 10) return 1.08;
  if (change7d > 0) return 1.03;
  if (change7d > -10) return 1.0;
  if (change7d > -30) return 0.95;
  return 0.9;
}

function maturityMultiplier(listedAt: string | null): number {
  if (!listedAt) return 1.0;
  const ageDays = (Date.now() - new Date(listedAt).getTime()) / (1000 * 60 * 60 * 24);
  if (ageDays < 30) return 1.25;
  if (ageDays < 90) return 1.15;
  if (ageDays < 180) return 1.08;
  if (ageDays < 365) return 1.0;
  return 0.95;
}

function chainDiversityBonus(chains: string[]): number {
  const unique = new Set(chains).size;
  if (unique >= 5) return 1.15;
  if (unique >= 3) return 1.1;
  if (unique >= 2) return 1.05;
  return 1.0;
}

function peerAnchorValue(proto: Protocol, allPreToken: Protocol[]): number {
  const sameCat = allPreToken.filter(p => p.category === proto.category);
  if (sameCat.length < 3) return 1.0;

  const withToken = sameCat.filter(p => p.mcap_usd && p.tvl_usd && p.tvl_usd > 0);
  if (withToken.length < 3) return 1.0;

  const ratios = withToken.map(p => p.mcap_usd! / p.tvl_usd!);
  const medRatio = median(ratios);
  if (medRatio <= 0) return 1.0;

  const implied = proto.tvl_usd * medRatio;
  return Math.min(2.0, Math.max(0.5, implied / (proto.tvl_usd * 1.5)));
}

function bootstrapRankRange(
  proto: Protocol,
  allPreToken: Protocol[],
  nBootstrap: number = 200
): { low: number; high: number } {
  const baseVal = calculateImpliedValue(proto, allPreToken);
  const values = allPreToken.map(p => calculateImpliedValue(p, allPreToken));
  const baseRank = values.filter(v => v > baseVal).length + 1;

  const ranks: number[] = [];
  for (let i = 0; i < nBootstrap; i++) {
    const sample = allPreToken.map(() => allPreToken[Math.floor(Math.random() * allPreToken.length)]);
    const sampleVals = sample.map(p => calculateImpliedValue(p, allPreToken));
    const rank = sampleVals.filter(v => v > baseVal).length + 1;
    ranks.push(rank);
  }
  return {
    low: Math.max(1, percentile(ranks, 10)),
    high: Math.min(allPreToken.length, percentile(ranks, 90))
  };
}

function calculateImpliedValue(proto: Protocol, allPreToken: Protocol[]): number {
  const base = CATEGORY_BASE[proto.category] ?? 1.2;
  const sizeCurve = huberSizeCurve(proto.tvl_usd);
  const growth = growthMultiplier(proto.change_7d);
  const maturity = maturityMultiplier(proto.listed_at);
  const chainDiv = chainDiversityBonus(proto.chains);
  const peerAnchor = peerAnchorValue(proto, allPreToken);

  const implied = proto.tvl_usd * base * sizeCurve * growth * maturity * chainDiv * peerAnchor;
  return Math.max(0, implied);
}

function peerOdds(proto: Protocol, allPreToken: Protocol[]): { pct: number; low: number; high: number } {
  const sameCat = allPreToken.filter(p => p.category === proto.category);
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

function buildFarmPlan(proto: Protocol, impliedValue: number): FarmPlan {
  const steps: FarmStep[] = [];
  let totalCost = 0;
  let totalTime = 0;
  let totalReward = 0;

  const tvl = proto.tvl_usd;
  const hasHighTvl = tvl > 50_000_000;
  const hasGrowth = proto.change_7d > 10;
  const ageDays = proto.listed_at ? (Date.now() - new Date(proto.listed_at).getTime()) / 86400000 : 999;
  const isNew = ageDays < 90;

  // Always include base farming steps
  const capital = tvl >= 5_000_000_000 ? 250 : tvl >= 1_000_000_000 ? 150 : tvl >= 100_000_000 ? 100 : 50;
  const chain = proto.chains.length > 0 ? proto.chains[0]! : "its main chain";
  const category = (proto.category ?? "").toLowerCase();
  let action = `Deposit $${capital} of USDC into ${proto.name} on ${chain} and keep the position open.`;
  if (category.includes("lend") || category.includes("cdp") || category.includes("collateral")) {
    action = `Supply $${capital} of USDC to ${proto.name} on ${chain} and keep the position open.`;
  } else if (category.includes("dex") || category.includes("yield") || category.includes("leveraged farm")) {
    action = `Provide $${capital} of liquidity to ${proto.name}'s main pool on ${chain} and keep the position open.`;
  } else if (category.includes("bridge")) {
    action = `Bridge $${capital} of USDC to ${chain} through ${proto.name} and use the bridged funds in its app.`;
  } else if (category.includes("staking") || category.includes("restak")) {
    action = `Stake $${capital} of the chain's staking asset through ${proto.name} and keep the receipt.`;
  } else if (category.includes("perpetual") || category.includes("derivative")) {
    action = `Deposit $${capital} of USDC as margin on ${proto.name} and open one small hedge.`;
  } else if (category.includes("prediction")) {
    action = `Fund $${capital} and place one market position on ${proto.name}.`;
  } else if (category.includes("curator") || category.includes("allocator")) {
    action = `Deposit $${capital} into a ${proto.name} vault on ${chain} and keep the shares.`;
  } else if (category.includes("stable")) {
    action = `Mint or deposit $${capital} of the stable asset through ${proto.name} on ${chain}.`;
  } else if (category.includes("rwa")) {
    action = `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  } else if (category.includes("insurance")) {
    action = `Buy $${capital} of cover from ${proto.name} on ${chain} and keep the policy.`;
  }

  steps.push({
    action: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
    protocol: proto.name,
    cost_usd: 3,
    time_hours: 0.1,
    expected_reward_usd: 0,
    confidence: 1.0
  });
  totalCost += 3;
  totalTime += 0.1;

  steps.push({
    action,
    protocol: proto.name,
    cost_usd: capital + (capital >= 150 ? 8 : 4),
    time_hours: 0.25,
    expected_reward_usd: impliedValue * 0.001,
    confidence: 0.7
  });
  totalCost += capital + (capital >= 150 ? 8 : 4);
  totalTime += 0.25;
  totalReward += impliedValue * 0.001;

  steps.push({
    action: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
    protocol: proto.name,
    cost_usd: 2,
    time_hours: 0.17,
    expected_reward_usd: impliedValue * 0.0005,
    confidence: 0.6
  });
  totalCost += 2;
  totalTime += 0.17;
  totalReward += impliedValue * 0.0005;

  const holdDays = ageDays === null ? 30 : ageDays < 180 ? 60 : ageDays < 365 ? 45 : 30;
  steps.push({
    action: `Hold the position for at least ${holdDays} days so the activity is counted in more than one snapshot.`,
    protocol: proto.name,
    cost_usd: capital,
    time_hours: holdDays * 24,
    expected_reward_usd: impliedValue * 0.002,
    confidence: 0.5
  });
  totalCost += capital;
  totalTime += holdDays * 24;
  totalReward += impliedValue * 0.002;

  steps.push({
    action: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
    protocol: proto.name,
    cost_usd: 0,
    time_hours: 0.17,
    expected_reward_usd: 0,
    confidence: 1.0
  });
  totalTime += 0.17;

  steps.push({
    action: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
    protocol: proto.name,
    cost_usd: 0,
    time_hours: 0.1,
    expected_reward_usd: 0,
    confidence: 1.0
  });
  totalTime += 0.1;

  // Optional bonus steps for high TVL, growth, or new protocols
  if (hasHighTvl) {
    steps.push({
      action: "Provide additional liquidity to core pools for higher yield",
      protocol: proto.name,
      cost_usd: 5000,
      time_hours: 2,
      expected_reward_usd: tvl * 0.0002,
      confidence: 0.85
    });
    totalCost += 5000;
    totalTime += 2;
    totalReward += tvl * 0.0002;
  }

  if (hasGrowth) {
    steps.push({
      action: "Stake governance token (if launched) or LP for points",
      protocol: proto.name,
      cost_usd: 2000,
      time_hours: 1,
      expected_reward_usd: impliedValue * 0.001,
      confidence: 0.7
    });
    totalCost += 2000;
    totalTime += 1;
    totalReward += impliedValue * 0.001;
  }

  if (isNew) {
    steps.push({
      action: "Early usage: bridge, swap, deposit for retroactive eligibility",
      protocol: proto.name,
      cost_usd: 100,
      time_hours: 3,
      expected_reward_usd: impliedValue * 0.005,
      confidence: 0.4
    });
    totalCost += 100;
    totalTime += 3;
    totalReward += impliedValue * 0.005;
  }

  steps.push({
    action: "Monitor for token announcement / TGE",
    protocol: proto.name,
    cost_usd: 0,
    time_hours: 0.5,
    expected_reward_usd: 0,
    confidence: 1.0
  });
  totalTime += 0.5;

  const netEV = totalReward - totalCost;
  const netPerHour = totalTime > 0 ? netEV / totalTime : 0;

  let verdict: "profitable" | "marginal" | "avoid";
  if (netPerHour > 100) verdict = "profitable";
  else if (netPerHour > 10) verdict = "marginal";
  else verdict = "avoid";

  return { steps, net_ev_per_hour: netPerHour, total_cost_usd: totalCost, total_time_hours: totalTime, verdict };
}

function buildFarmSteps(farm: FarmPlan): string[] {
  return farm.steps.map(step => 
    `${step.action} Cost: $${step.cost_usd.toLocaleString()}. Time: ${step.time_hours}h.`
  );
}

function buildEvidence(proto: Protocol, implied: number, components: ValueComponents, peer: { pct: number; low: number; high: number }): EvidenceItem[] {
  const change7d = proto.change_7d ?? 0;
  return [
    { label: "TVL", value: `$${(proto.tvl_usd / 1e6).toFixed(2)}M`, source: "DefiLlama" },
    { label: "7d Change", value: `${change7d > 0 ? "+" : ""}${change7d.toFixed(2)}%`, source: "DefiLlama" },
    { label: "Age", value: proto.listed_at ? `${Math.floor((Date.now() - new Date(proto.listed_at).getTime()) / 86400000)} days` : "Unknown", source: "DefiLlama" },
    { label: "Chains", value: proto.chains.join(", "), source: "DefiLlama" },
    { label: "Category Base", value: `${(CATEGORY_BASE[proto.category] ?? 1.2).toFixed(2)}x`, source: "Internal" },
    { label: "Size Curve", value: `${components.size_curve.toFixed(2)}x`, source: "Huber log(TVL)" },
    { label: "Growth Mult", value: `${components.growth.toFixed(2)}x`, source: "7d change" },
    { label: "Maturity Mult", value: `${components.maturity.toFixed(2)}x`, source: "Listed date" },
    { label: "Chain Diversity", value: `${components.chain_diversity.toFixed(2)}x`, source: `${new Set(proto.chains).size} chains` },
    { label: "Peer Anchor", value: `${components.peer_anchor.toFixed(2)}x`, source: `Category peers (${peer.pct}% launched)` },
    { label: "Implied Value", value: `$${(implied / 1e6).toFixed(2)}M`, source: "Model" },
    { label: "Token Launch Odds", value: `${peer.pct}% (${peer.low}%–${peer.high}%)`, source: "Category bootstrap CI" }
  ];
}

export function rankAll(snap: Snapshot, watchlist: string[]): { board: BoardRow[]; detail: Record<string, DetailView> } {
  const all = snap.protocols;
  
  // Pre-token protocols: no token recorded (mcap_usd, gecko_id, symbol all null)
  const allPreToken = all.filter(p => isPreToken(p));
  
  // Rankable pre-token protocols (excludes CEX, Bridge, Liquid Staking, versioned, exchange names)
  const rankablePreToken = allPreToken.filter(p => isRankable(p));
  
  // Watchlist protocols (floor) - must be included
  const watchSet = new Set(watchlist);
  const watchlistProtocols = rankablePreToken.filter(p => watchSet.has(p.slug));
  
  // Early radar: rankable pre-token protocols below the floor, by TVL
  const EARLY_ROWS = 200;
  const earlyProtocols = rankablePreToken
    .filter(p => !watchSet.has(p.slug) && p.tvl_usd < snap.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .slice(0, EARLY_ROWS);
  
  // Combine watchlist + early protocols
  const chosen = [...watchlistProtocols, ...earlyProtocols];
  const chosenSet = new Set(chosen.map(p => p.slug));
  
  // Also add any watchlist protocols that might not be rankable (for coverage)
  for (const slug of watchlist) {
    if (!chosenSet.has(slug)) {
      const p = all.find(proto => proto.slug === slug);
      if (p) chosen.push(p);
    }
  }
  
  // Score all chosen protocols
  const valued = chosen.map(p => ({
    ...p,
    implied: calculateImpliedValue(p, rankablePreToken),
    peer: peerOdds(p, rankablePreToken)
  })).sort((a, b) => b.implied - a.implied);

  const board: BoardRow[] = valued.map((v, i) => {
    const components = {
      size_curve: huberSizeCurve(v.tvl_usd),
      growth: growthMultiplier(v.change_7d),
      maturity: maturityMultiplier(v.listed_at),
      category_base: CATEGORY_BASE[v.category] ?? 1.2,
      chain_diversity: chainDiversityBonus(v.chains),
      peer_anchor: peerAnchorValue(v, rankablePreToken)
    };
    const rankRange = bootstrapRankRange(v, rankablePreToken);
    const farm = buildFarmPlan(v, v.implied);

    return {
      slug: v.slug,
      name: v.name,
      category: v.category ?? "Unknown",
      tvl: v.tvl_usd,
      change_7d: v.change_7d ?? 0,
      implied_value_usd: Math.round(v.implied),
      implied_value_low: Math.round(v.implied * 0.7),
      implied_value_high: Math.round(v.implied * 1.4),
      peer_odds_pct: v.peer.pct,
      farm_ev_per_hour: farm.net_ev_per_hour,
      rank: i + 1,
      rank_low: rankRange.low,
      rank_high: rankRange.high,
      has_token: false,
      farm_steps: buildFarmSteps(farm)
    };
  });

  const detail: Record<string, DetailView> = {};
  for (const v of valued) {
    const components: ValueComponents = {
      size_curve: huberSizeCurve(v.tvl_usd),
      growth: growthMultiplier(v.change_7d),
      maturity: maturityMultiplier(v.listed_at),
      category_base: CATEGORY_BASE[v.category] ?? 1.2,
      chain_diversity: chainDiversityBonus(v.chains),
      peer_anchor: peerAnchorValue(v, rankablePreToken)
    };
    const implied = calculateImpliedValue(v, rankablePreToken);
    const peer = peerOdds(v, rankablePreToken);
    const farm = buildFarmPlan(v, implied);
    const evidence = buildEvidence(v, implied, components, peer);

    detail[v.slug] = {
      slug: v.slug,
      name: v.name,
      category: v.category ?? "Unknown",
      chains: v.chains,
      tvl_usd: v.tvl_usd,
      change_7d: v.change_7d ?? 0,
      age_days: v.listed_at ? Math.floor((Date.now() - new Date(v.listed_at).getTime()) / 86400000) : 0,
      implied_value_usd: Math.round(implied),
      implied_value_low: Math.round(implied * 0.7),
      implied_value_high: Math.round(implied * 1.4),
      peer_odds_pct: peer.pct,
      peer_odds_low: peer.low,
      peer_odds_high: peer.high,
      farm_ev_per_hour: farm.net_ev_per_hour,
      farm_plan: farm,
      value_components: components,
      evidence
    };
  }

  board.forEach(b => {
    const d = detail[b.slug];
    if (d) b.farm_ev_per_hour = d.farm_ev_per_hour;
  });

  return { board, detail };
}

export function buildDetail(snap: Snapshot, watchlist: string[], slug: string): DetailView | null {
  const { detail } = rankAll(snap, watchlist);
  return detail[slug] ?? null;
}