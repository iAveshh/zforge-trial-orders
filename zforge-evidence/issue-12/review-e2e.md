# End to end review, issue-12 (PR 22)

The app ran at http://127.0.0.1:3000 (`aiReview.e2e.use`: api, browser). The change only edits `docs/api.md`, which the app does not serve, so the browser was not used: no criterion concerns a page. The checks below send requests to the app for the calls the Errors section documents. Requests were sent with `node .zforge/zforge.mjs review http`.

| # | Criterion | Request | Response | Result |
|---|---|---|---|---|
| 1 | 4 | GET /api/products?q=%00 | 400 invalid_input | FAIL: the Errors table does not list GET /api/products for invalid_input (finding f-1) |
| 2 | 5 | POST /api/orders/0/place | 404 not_found | pass |
| 3 | 5 | POST /api/orders/999999/place | 404 not_found, "Order not found" | pass |
| 4 | 3 | POST /api/products with Origin https://evil.example | 403 foreign_origin | pass |
| 5 | 5 | GET /api/orders/1/place (wrong method) | 404 not_found | pass |
| 6 | 3 | POST /api/orders/1/lines with a body that is not JSON | 400 invalid_input | pass |
| 7 | 4 | GET /api/orders.csv (listed in the internal_error row) | 200 text/csv, attachment orders.csv | pass |

Not exercised end to end: the 413 too_large row (it needs a body over 102,400 bytes). It was checked against `src/http/body.ts:15` by reading. Criteria 1, 2, 6, 7 and 8 are about the text of `docs/api.md` and the test result; they were checked by reading the file, the diff and the trusted test result, not by requests.

Screenshots: none taken (no criterion concerns a page).
