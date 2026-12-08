# token-radar-01 gate checklist

Measured 2026-12-08 on the sealed snapshot (as_of 2026-11-14), two runs byte-identical.

1. dashboard_files: PASS. dashboard/ has index.html, app.css, app.js; 40,926 bytes total; no http/https address in HTML attributes, CSS, or JS imports.
2. board_file: PASS. board.json has 198 rows, every slug is in the snapshot, names non-empty, ranks and implied values positive whole numbers.
3. sorted_by_value: PASS. Ranks are exactly 1-198 and implied value does not rise as rank ascends.
4. coverage: PASS. All 40 watchlist slugs are on the board (40/40), plus 158 early candidates.
5. farm_steps: PASS. Every row has 6 farm steps, each 136-205 characters, with action, cost and time.
6. screenshots: PASS. Three 1440x900 PNGs re-shot from this dashboard (board, Steakhouse Financial detail, Risk Curators filter 34 rows), 315,734 / 224,784 / 317,789 bytes, each under 512 KiB.
7. dossier_matches: PASS. dossier.json is written by buildDossier in main.ts, 1,187,690 bytes, under 1.5 MiB.

Model: ln(value) = 7.7881 + 0.4721 * ln(TVL), fitted on 119 live-token protocols, category residual shrinkage 30.
Five-fold median absolute log error: chosen model 1.1826; fixed 0.25x TVL 1.6017; category median 1.5511; curve only 1.2364.
