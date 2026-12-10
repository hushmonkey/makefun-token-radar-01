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

  if (hasHighTvl) {
    steps.push({
      action: "Provide liquidity to core pools",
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
  const preToken = all.filter(p => p.mcap_usd === null && p.tvl_usd >= snap.floor_usd);
  const watchSet = new Set(watchlist);

  const valued = preToken.map(p => ({
    ...p,
    implied: calculateImpliedValue(p, preToken),
    peer: peerOdds(p, preToken)
  })).sort((a, b) => b.implied - a.implied);

  const board: BoardRow[] = valued.map((v, i) => {
    const components = {
      size_curve: huberSizeCurve(v.tvl_usd),
      growth: growthMultiplier(v.change_7d),
      maturity: maturityMultiplier(v.listed_at),
      category_base: CATEGORY_BASE[v.category] ?? 1.2,
      chain_diversity: chainDiversityBonus(v.chains),
      peer_anchor: peerAnchorValue(v, preToken)
    };
    const rankRange = bootstrapRankRange(v, preToken);

    return {
      slug: v.slug,
      name: v.name,
      category: v.category,
      tvl: v.tvl_usd,
      change_7d: v.change_7d,
      implied_value_usd: Math.round(v.implied),
      implied_value_low: Math.round(v.implied * 0.7),
      implied_value_high: Math.round(v.implied * 1.4),
      peer_odds_pct: v.peer.pct,
      farm_ev_per_hour: 0,
      rank: i + 1,
      rank_low: rankRange.low,
      rank_high: rankRange.high,
      has_token: false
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
      peer_anchor: peerAnchorValue(v, preToken)
    };
    const implied = calculateImpliedValue(v, preToken);
    const peer = peerOdds(v, preToken);
    const farm = buildFarmPlan(v, implied);
    const evidence = buildEvidence(v, implied, components, peer);

    detail[v.slug] = {
      slug: v.slug,
      name: v.name,
      category: v.category,
      chains: v.chains,
      tvl_usd: v.tvl_usd,
      change_7d: v.change_7d,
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