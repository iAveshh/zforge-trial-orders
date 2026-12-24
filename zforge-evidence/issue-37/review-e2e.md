# End to end check: issue-37 (PR 63), round 2

The app was running at http://127.0.0.1:3000 (the `aiReview.e2e.ready` address). Checks used only `node .zforge/zforge.mjs review http`. No browser screenshots were taken, because no acceptance criterion is a page. The app database started empty, so I created products 1 to 4 (BOLT-M6, NUT-M6, BOLT,M6, BOLT"M6) and price list 1 (Review trade list) for these checks. Those rows are in the app's test database only.

## Results, criterion by criterion

- Criterion 1: pass. POST /api/price-lists/1/import with `code,price\nBOLT-M6,5.90\n` gave 200 `{"imported":1}`. GET then showed productId 1 at 590.
- Criterion 2: pass. Unknown code on line 3 gave 400 invalid_input `Line 3: unknown code`. A price of 100000.01 on line 2 gave 400 `Line 2: price above 100000.00`. The list stayed unchanged after both.
- Criterion 3: pass. An import of NUT-M6 only left productId 1 at 590.
- Criterion 4: pass. Bad header gave `Line 1`, wrong field count gave `Line 2`, unclosed quote gave `Line 2`, empty line gave `Line 3`, and a repeated code gave `Line 3`. No price was written by any of them.
- Criterion 5: pass. Unknown list 999999 gave 404 not_found. A body with no `csv` gave 400 invalid_input `CSV must be text`.
- Criterion 6: not an app check. Read docs/api.md (section at line 67 and the error table rows) and the test-result.json (exit 0) and test-output.txt (387 tests passed).
- Criterion 7: pass. `"BOLT,M6",5.90` set productId 2 (code BOLT,M6) to 590. `"BOLT""M6",1` set productId 4 (code BOLT"M6) to 100.
- Criterion 8: pass. A header-only import gave 200 `{"imported":0}`, and the prices before and after were identical.

## Totals

7 checks passed, 0 failed (criterion 6 is not counted, since it was checked from files and the test run).

## Not exercised

- Screenshots: none taken, since no acceptance criterion is a page.
- Payload size (413) and cross-origin (403) were not sent to the app. They are covered by the test suite (test/price-lists.test.ts), and no acceptance criterion names them.
