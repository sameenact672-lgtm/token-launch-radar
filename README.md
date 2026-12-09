# Token Launch Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/sameenact672-lgtm/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/sameenact672-lgtm/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar for make.fun's token-radar-01 competition. It reads the sealed DefiLlama snapshot, ranks 198 protocols that record no token by implied launch value, and shows a value interval, readiness score, live comparables and a concrete farm plan for each one.

## Model

`ln(value) = 8.2193 + 0.4558 * ln(TVL)`, fitted by weighted least squares on the live-token protocols (83 kept in board-eligible categories of 94 eligible, minus 11 whose live cap sits more than about 32x above or 19x below the first fit; bridges and liquid staking/restaking downweighted to 0.1, very large protocols gently downweighted), with the slope shrunk weakly toward square-root scaling, a category residual shrunk by 80 plus a trimmed-mean second category pass shrunk by 260, a fitted chain-reach term capped at three chains, a hard-shrunk ln(TVL) curvature term, and bounded momentum, maturity and chain-reach adjustments. Five-fold median absolute log error over the 94-protocol calibration sample is 1.0708, versus 1.4953 for a flat 0.25x TVL multiple, 1.6104 for category medians and 1.4025 for the curve alone.

## Run

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

Outputs `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json`. No network, Node standard library only, deterministic across runs. See `GATE-CHECKLIST.md` for the seven gate checks and `PROPOSAL.md` for the research and design.
