# End to end checks: issue-37, PR 63

The app ran at http://127.0.0.1:3000 (ready check passed). Requests went through `review http` and one page through `review screenshot`. The database was empty at the start; I created products BOLT-M6 (id 1), BOLT,M6 (id 2), BOLT"M6 (id 3) and price list "Review list" (id 1) first.

| Criterion | Requests | Result | Evidence |
|---|---|---|---|
| 1 | POST /api/price-lists/1/import, `BOLT-M6,5.90` | pass | 200 `{"imported":1}`; GET /api/price-lists shows productId 1 at 590 |
| 2 | Import with `NOPE-1` on line 3; import with `100000.01` on line 2 | pass | 400 `Line 3: unknown code`; 400 `Line 2: price above 100000.00`; list unchanged afterwards |
| 3 | AC7 import that does not name product 1 | pass | product 1 still 590 |
| 4 | Bad header; wrong field count; unclosed quote; empty line; repeated code | pass | 400 with `Line 1`, `Line 2`, `Line 3`, `Line 3`, `Line 3`; no prices saved |
| 5 | Import to list 999999; body with no `csv` | pass | 404 `not_found`; 400 `CSV must be text` |
| 6 | docs/api.md and error table (read from the diff); test run | pass | section and five table rows present; `scripts/test.sh` exit 0, 386 tests |
| 7 | `"BOLT,M6",3`; `"BOLT""M6",4` | pass | product 2 at 300; product 3 at 400 |
| 8 | Header-only file | pass | 200 `{"imported":0}`; prices unchanged |

Screenshot: `zforge-work/e2e/review-e2e-1.png` (GET /api/price-lists after the imports, showing productId 1 at 590, productId 2 at 300, productId 3 at 400).

Passed: 8. Failed: 0.
