# token-radar-01 gate checklist

Measured 2026-12-08 on the sealed snapshot (as_of 2026-11-14), two runs byte-identical.
Gitee master 92ed721 (calibration sample 119 -> 94: bridges, liquid staking/restaking and exchanges excluded from the fit; chain-reach term log2(chains) capped at 2, shrinkage 80).

1. dashboard_files: PASS. dashboard/ has index.html, app.css, app.js; 41,062 bytes total; no http/https address in HTML attributes, CSS, or JS imports.
2. board_file: PASS. board.json has 198 rows, every slug is in the snapshot, names non-empty, ranks and implied values positive whole numbers.
3. sorted_by_value: PASS. Ranks are exactly 1-198 and implied value does not rise as rank ascends (first 47,204,661 -> last 3,212,981).
4. coverage: PASS. All 40 watchlist slugs are on the board (40/40), plus 158 early candidates.
5. farm_steps: PASS. Every row has 6 farm steps, each 136-205 characters, with action, cost and time.
6. screenshots: PASS. Three 1440x900 PNGs re-shot from this dashboard (313,986 / 222,678 / 313,905 bytes, each under 512 KiB): board page (rank 1 Steakhouse Financial $47.2M, matching the new model), Steakhouse Financial detail (#p=steakhouse-financial, rank 1, $47,204,661), Risk Curators filter (#category=Risk%20Curators, 34 of 198 rows).
7. dossier_matches: PASS. dossier.json is written by buildDossier in main.ts, 1,177,508 bytes with the re-shot screenshots, under 1.5 MiB. (It is regenerated at grade time from the submitted files.)

Model: ln(value) = 8.9978 + 0.4049 * ln(TVL), fitted on 94 live-token protocols in board-eligible categories, category residual shrinkage 80, chain-reach term log2(chains) capped at 2.
Five-fold median absolute log error (trained on the 94-protocol sample, tested on all 119 live protocols): chosen model 1.1280; fixed 0.25x TVL 1.6017; category median 1.5511; curve only 1.2364. (Previous version: shrinkage 80, chain-reach capped, fit on 119, error 1.1482; first submitted version: 1.1826.)
