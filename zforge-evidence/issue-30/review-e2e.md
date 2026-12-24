# End to end check, issue-30 (round 2)

App at http://127.0.0.1:3000. Live checks were sent with `node .zforge/zforge.mjs review http` and `review screenshot`. Checks that need a service failure or a line named twice are covered by the trusted test run and are marked as such.

| AC | Check | Result | Evidence |
|----|-------|--------|----------|
| 1 | GET /returns/1/print: 200, title and h1 "Credit note" | pass | HTTP response; review-e2e-1.png |
| 2 | Page shows customer, the line (1 x 6.43, 20.00%, tax 1.29, net 6.43) and total 7.72 = refundCents 772 | pass | HTTP response; review-e2e-1.png |
| 3 | Request to service and totals check | test only | test/returns-print.test.ts "sends the service a credit note" (passed) |
| 4 | No Shipping row on credit note; GET /invoices/1/print keeps Shipping 7.50 | pass | GET /returns/1/print and GET /invoices/1/print responses |
| 5 | Return 1 total 7.72 (772), return 2 total 7.71 (771) | pass | GET /api/orders/1/returns; GET /returns/2/print response |
| 6 | Line named twice, one row, total = refund | test only | test/returns-print.test.ts AC6 (passed); no such return in live data, no write made |
| 7 | Mismatch: 502, data-code totals_differ, no page | test only | test/returns-print.test.ts AC7 (passed) |
| 8 | Service down or silent: 502, data-code invoice_service_unavailable | test only | test/returns-print.test.ts AC8 (passed) |
| 9 | Malformed and unknown id: 404, data-code not_found | pass | GET /returns/abc/print and GET /returns/999999/print responses |
| 10 | POST with state and no condition: 400 with the message | pass | POST /api/orders/1/returns response |
| 11 | GET returns list has condition and no state | pass | GET /api/orders/1/returns response |
| 12 | Column is condition (migration 013) | test only | test/returns-condition-migration.test.ts (passed) |
| 13 | Print changes no stock | pass | GET /api/products/1/stock: 18 before and after |
| 14 | Print works before refund (refundedAt null) | pass | GET /api/orders/1/returns; GET /returns/1/print |
| 15 | Service refuses bad before, title, show_shipping | test only | invoice-service Python tests: 43 passed |
| 16 | docs/api.md has condition and the print route | read only | diff of docs/api.md |

Live checks passed: 9 (AC1, AC2, AC4, AC5, AC9, AC10, AC11, AC13, AC14). Failed: 0.

Not exercised live: the 502 cases (AC7, AC8), which need the invoice service to fail or disagree, and the line named twice (AC6). These are covered by the trusted test run, which passed.

Previous findings f-1, f-2 and f-3: the 502 and 404 pages now carry data-code. f-3 was checked live; f-1 and f-2 are checked in the code and the passing tests.

Screenshots: review-e2e-1.png (credit note of return 1).
