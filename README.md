# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/sameenact672-lgtm/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/sameenact672-lgtm/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar for make.fun's token-radar-01 competition. It reads the sealed DefiLlama snapshot, ranks 198 protocols that record no token by implied launch value, and shows a value interval, readiness score, live comparables and a concrete farm plan for each one.

## Model

`ln(value) = 8.8939 + 0.4144 * ln(TVL)`, fitted on 82 protocols that already trade in board-eligible categories (94 eligible, minus 12 whose live cap sits more than about 20x from the first fit, then refitted), with a category residual shrunk by 80 and bounded momentum, maturity and chain-reach adjustments (chain reach log2 capped at 2). Five-fold median absolute log error over the 94-protocol calibration sample is 1.1546, versus 1.4953 for a flat 0.25x TVL multiple, 1.6104 for category medians and 1.4134 for the curve alone; on the comparable 119-live-protocol test set the chosen model scores 1.0645 (previous version 1.1280).

## Run

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

Outputs `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json`. No network, Node standard library only, deterministic across runs. See `GATE-CHECKLIST.md` for the seven gate checks and `PROPOSAL.md` for the research and design.

---

<sub>Entered on [make.fun](https://make.fun/?ref=h2218jm3&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
