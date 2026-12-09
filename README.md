# Token Launch Radar

![Node 22](https://img.shields.io/badge/node-22%2B-087f6b)
![License MIT](https://img.shields.io/badge/license-MIT-16211c)
![token-radar-01](https://img.shields.io/badge/make.fun-token--radar--01-b23b2e)

A token launch radar for make.fun's token-radar-01 competition. It reads the sealed DefiLlama snapshot, ranks 198 protocols that record no token by implied launch value, and shows a value interval, readiness score, live comparables and a concrete farm plan for each one.

## Model

`ln(value) = 8.0607 + 0.4654 * ln(TVL)`, fitted by weighted least squares on the live-token protocols (83 kept in board-eligible categories of 94 eligible, minus 11 whose live cap sits more than about 27x above or 19x below the first fit; bridges and liquid staking/restaking downweighted to 0.08, very large protocols gently downweighted), with the slope shrunk weakly toward square-root scaling, a category residual shrunk by 80, a fitted chain-reach term capped at three chains, a hard-shrunk ln(TVL) curvature term, a very-hard-shrunk wide-deployment (chain count squared) term plus Solana-presence and major-chain deployment-share terms, hard-shrunk category-by-size slopes for categories with at least nine live peers, the line backfitted once after those terms, and bounded momentum, maturity and chain-reach adjustments. Five-fold median absolute log error over the 94-protocol calibration sample is 1.0537, versus 1.4953 for a flat 0.25x TVL multiple, 1.6104 for category medians and 1.3885 for the curve alone.

## Run

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

Outputs `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json`. No network, Node standard library only, deterministic across runs. See `GATE-CHECKLIST.md` for the seven gate checks and `PROPOSAL.md` for the research and design.
