# End to end review: issue-37 (PR 63)

The app ran at http://127.0.0.1:3000 (`/health` ready). The database was empty, so I seeded two products (BOLT-M6, BOLT,M6) and a price list through the API, then checked each criterion with `node .zforge/zforge.mjs review http`. No screenshots were taken: no criterion involves a page, so the browser was not needed. Request bodies are in `zforge-work/review/data/`.

| Criterion | Request(s) | Result |
|---|---|---|
| 1 import sets the price | POST /api/price-lists/1/import, `code,price\nBOLT-M6,5.90` | pass: 200 `{"imported":1}` |
| 2 bad line saves nothing | POST import, BOLT-M6,7 then NOPE-1 on line 3 | pass: 400 `Line 3: unknown code`; prices unchanged |
| 3 other prices kept | POST /prices productId 2 = 777; import BOLT-M6,2 | pass: 200; product 2 still 777 |
| 4 bad file, nothing saved | bad header, `BOLT-M6,5,9`, `"BOLT-M6,5`, trailing empty line, duplicate | pass: 400 `Line 1`, `Line 2` (x2), `Line 3` (x2); no write |
| 5 unknown list / no csv | POST /api/price-lists/999999/import; body `{"text":...}` | pass: 404 `not_found`; 400 `CSV must be text` |
| 6 docs and tests | docs/api.md read; test-result.json exit 0 | checked by reading files and the trusted test run, not by an HTTP request; not counted below |
| 7 quoted code | `"BOLT,M6",5.90`; `"BOLT""M6",1` | pass: 200 and BOLT,M6 at 590; the doubled quote read as one quote (line 2 unknown code) |
| 8 header only | `code,price\n` | pass: 200 `{"imported":0}`; prices unchanged |

Totals for criteria 1 to 5, 7 and 8 (checked over HTTP): 7 passed, 0 failed. Criterion 6 is checked from the files and the trusted test run.
