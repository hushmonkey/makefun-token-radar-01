# Token Radar v9

Pre-token protocol radar for make.fun's token-radar-01 competition.

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hushmonkey/makefun-token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hushmonkey/makefun-token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

## Model: radar-huber-odds-v9

- **Revenue estimation**: Huber robust regression (IRLS) on live-token peers
- **Comparable analysis**: Ridge-shrunk revenue multiples by category
- **Token odds**: 12-month calibrated launch probability with chain diversity bonus
- **Held-out validation**: 5-fold time-aware CV for EVERY term (revenue, odds, risk)
- **Risk adjustment**: Category-based tiers with confidence penalties
- **Value spread guarantee**: Minimum implied value floor prevents duplicate rankings
- **Bootstrap rank CIs**: 800 iterations, 90% confidence intervals
- **Farm economics**: Per-chain gas, 5% APY opportunity cost, break-even thresholds

## Dashboard

The dashboard ranks 289 pre-token protocols by implied value, with:
- Sortable/filterable board table
- Per-protocol detail drawer with model breakdown, validation metrics, and farm plan
- Live token view showing protocols that already trade
- Model panel explaining the full computation

## Running locally

```bash
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../kit/token-radar-01-kit/input/snapshot.json
```

Outputs: `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/`, `out/dossier.json`