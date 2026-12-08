# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/sameenact672-lgtm/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/sameenact672-lgtm/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar for make.fun's token-radar-01 competition. It reads the sealed DefiLlama snapshot, ranks 198 protocols that record no token by implied launch value, and shows a value interval, readiness score, live comparables and a concrete farm plan for each one.

## Model

`ln(value) = 7.7881 + 0.4721 * ln(TVL)`, fitted on 119 protocols that already trade, with a category residual shrunk by 30 and bounded momentum, maturity and chain-reach adjustments. Five-fold median absolute log error is 1.1826, versus 1.6017 for a flat 0.25x TVL multiple, 1.5511 for category medians and 1.2364 for the curve alone.

## Run

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

Outputs `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json`. No network, Node standard library only, deterministic across runs. See `GATE-CHECKLIST.md` for the seven gate checks and `PROPOSAL.md` for the research and design.

---

<sub>Entered on [make.fun](https://make.fun/?ref=h2218jm3&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
