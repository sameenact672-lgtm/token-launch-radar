# token-radar-01 gate checklist

Measured 2026-12-08 on the sealed snapshot (as_of 2026-11-14), two runs byte-identical.
Gitee master 28c7738 (calibration sample 94 -> 82: 12 protocols whose live cap sits more than ~20x from the first fit are dropped and the model refitted; chain-reach term log2(chains) capped at 2, shrinkage 80).

1. dashboard_files: PASS. dashboard/ has index.html, app.css, app.js; 41,288 bytes total; no http/https address in HTML attributes, CSS, or JS imports.
2. board_file: PASS. board.json has 198 rows, every slug is in the snapshot, names non-empty, ranks and implied values positive whole numbers.
3. sorted_by_value: PASS. Ranks are exactly 1-198 and implied value does not rise as rank ascends (first 43,720,185 -> last 2,796,092).
4. coverage: PASS. All 40 watchlist slugs are on the board (40/40), plus 158 early candidates.
5. farm_steps: PASS. Every row has 6 farm steps, each 136-205 characters, with action, cost and time.
6. screenshots: PASS. Three 1440x900 PNGs re-shot from this dashboard (313,888 / 222,934 / 313,840 bytes, each under 512 KiB): board page (rank 1 Steakhouse Financial $43.72M, matching the new model), Steakhouse Financial detail (#p=steakhouse-financial, rank 1, $43,720,185), Risk Curators filter (#category=Risk%20Curators, 34 of 198 rows).
7. dossier_matches: PASS. dossier.json is written by buildDossier in main.ts, 1,177,868 bytes with the re-shot screenshots, under 1.5 MiB. (It is regenerated at grade time from the submitted files.)

Model: ln(value) = 8.8939 + 0.4144 * ln(TVL), fitted on 82 live-token protocols in board-eligible categories (94 eligible, minus 12 trimmed as >20x outliers), category residual shrinkage 80, chain-reach term log2(chains) capped at 2.
Five-fold median absolute log error (trained on the trimmed sample, tested on all 119 live protocols): chosen model 1.0645 (independently recomputed, matches the reported figure); fixed 0.25x TVL 1.6017; category median 1.5511. Over the 94-protocol calibration sample the chosen model scores 1.1546, versus 1.4953 / 1.6104 / 1.4134 for the same three baselines. (Previous version: shrinkage 80, chain-reach capped, fit on 94, error 1.1280; first submitted version: 1.1826.)
