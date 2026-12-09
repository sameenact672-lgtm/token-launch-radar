# token-radar-01 gate checklist

Measured 2026-12-08 on the sealed snapshot (as_of 2026-11-14), two runs byte-identical.

1. dashboard_files: PASS. dashboard/ has index.html, app.css, app.js; 41,642 bytes total; no http/https address in HTML attributes, CSS, or JS imports.
2. board_file: PASS. board.json has 198 rows, every slug is in the snapshot, names non-empty, ranks and implied values positive whole numbers.
3. sorted_by_value: PASS. Ranks are exactly 1-198 and implied value does not rise as rank ascends.
4. coverage: PASS. All 40 watchlist slugs are on the board (40/40), plus 158 early candidates.
5. farm_steps: PASS. Every row has 6 farm steps, each 136-205 characters, with action, cost and time.
6. screenshots: PASS. Three 1440x900 PNGs of the current dashboard (board, Steakhouse Financial detail, Dexs filter), each under 512 KiB.
7. dossier_matches: PASS. dossier.json is written by buildDossier in main.ts and is under 1.5 MiB.

Model: ln(value) = 8.0769 + 0.4644 * ln(TVL), weighted fit on live-token protocols (83 kept in board-eligible categories of 94 eligible minus 11 extreme-residual outliers over about 27x above or 19x below the first fit; board-excluded categories downweighted to 0.08, giants gently downweighted), slope shrunk weakly toward square-root scaling, category residual shrinkage 80 plus a trimmed-mean second category pass shrunk by 3000, fitted chain-reach term capped at three chains, hard-shrunk ln(TVL) curvature term, very-hard-shrunk wide-deployment term, hard-shrunk category-by-size slopes, line backfitted once after those terms.
Five-fold median absolute log error over the 94-protocol calibration sample: chosen model 1.0561; fixed 0.25x TVL 1.4953; category median 1.6104; curve only 1.3897.
