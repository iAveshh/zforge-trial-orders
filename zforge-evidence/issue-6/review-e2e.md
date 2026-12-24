# End to end review: issue-6 (PR 14), round 2

The app did not start this round (zforge's review facts). I did not exercise the app: no `review http` or `review screenshot` requests were sent. No end to end checks ran, so none passed or failed here.

Acceptance criteria were checked from the code and the trusted test record instead:

| Criterion | Result | Basis |
|---|---|---|
| 1 status, content type, attachment name | met (code and test) | src/orders/routes.ts, src/app.ts send(); test passed |
| 2 header and CRLF | met (code and test) | src/orders/csv.ts; test passed |
| 3 all orders, newest first | met (code and test) | src/orders/store.ts listOrderExport; test passed |
| 4 dates and empty delivery | met (code and test) | src/orders/csv.ts ordersCsv; test passed |
| 5 total NNN.NN | met (code and test) | orderTotals and formatCents; test passed |
| 6 unfilled total, 7.50 with no lines | met (code and test) | orderTotals([]); test passed |
| 7 invoiced total equals invoice | met (code and test) | test passed |
| 8 CSV quoting | met (code and test) | src/orders/csv.ts csvField; tests passed |
| 9 empty database | met (code and test) | test passed |
| 10 orders page link | met (code and test) | src/orders/pages.ts; test passed |
| 11 docs | met (code and test) | docs/api.md; test passed |
| 12 test and build | met (trusted record) | zforge-evidence/issue-6/test-result.json exit 0; this run could not rerun the test script |

No screenshots were taken this round (`review-e2e-*.png` does not exist for this round).
