# End to end: issue-30 (credit note), round 3

The app at http://127.0.0.1:3000 was reachable (GET /health: 200, database and invoice service ok). Its database was empty when this round started, so I created the data through the API: product BOLT-M6 (643 cents, 20%, stock 10), customer Harbour Hardware, order 1 with 4 pieces, placed, shipped (stock 6), invoiced (INV-2026-00001), then three returns (1 piece, 1 piece, and one return naming the line twice with 1 + 1 pieces). Return 1 was refunded through the API. Only the API and browser commands were used.

## Criterion by criterion

| AC | Live check | Result | Evidence |
|---|---|---|---|
| 1 | GET /returns/1/print: 200, title and heading "Credit note" | pass | review-e2e-1.png |
| 2 | Page of return 1: customer name and address, row BOLT-M6 1 / 6.43 / 20.00% / 1.29 / 6.43, Total 7.72 = refundCents 772 | pass | review-e2e-1.png, GET /api/orders/1/returns |
| 3 | Page made by the service; totals equal the refunds (772, 771, 1543). Request content checked by the trusted test | pass | test/returns-print.test.ts |
| 4 | GET /returns/1/print has no Shipping row; GET /invoices/1/print keeps Shipping 7.50 (Total 38.36) | pass | review-e2e-2.png |
| 5 | Return 1 total 7.72 (refundCents 772); return 2 total 7.71 (refundCents 771), tax 1.28 | pass | GET /returns/2/print |
| 6 | Return 3 names line 1 twice: one row, quantity 2, Total 15.43 = refundCents 1543 | pass | GET /returns/3/print |
| 7 | Not triggered live (needs the invoice service to answer wrongly). Code and trusted tests checked | not exercised live; met by test | src/invoices/store.ts:86, test-output.txt |
| 8 | Not triggered live (needs the invoice service stopped). Code and trusted tests checked | not exercised live; met by test | src/invoices/service.ts:32, test-output.txt |
| 9 | GET /returns/999999/print, /returns/abc/print, /returns/01/print: 404 with data-code "not_found" | pass | HTML bodies of the three answers |
| 10 | POST /api/orders/1/returns with `state`: 400 invalid_input, "Condition must be unopened or damaged"; with `condition`: 201, answer has `condition` | pass | API answers (the refused body wrote nothing) |
| 11 | GET /api/orders/1/returns and POST /api/returns/1/refund: `condition`, no `state` | pass | API answers |
| 12 | The API reads and returns the stored `condition` values | pass | API answers; migration test passed in trusted run |
| 13 | Stock of product 1 is 6 after shipping and after the prints; refund of return 1 still 772 after printing | pass | GET /api/products/1/stock |
| 14 | Returns 1 and 2 printed with refundedAt null (before any refund); return 1 printed again after its refund | pass | GET /api/orders/1/returns, GET /returns/1/print |
| 15 | Not reachable live (the invoice service has no address the review may use). Checked by the Python tests | not exercised live; met by test | invoice-service/test_server.py, test_totals.py, 43 passed |
| 16 | Docs read; no `state` word in docs/api.md; print route and its error rows documented | read check, not live | docs/api.md |

Counts: 12 criteria passed live, 0 failed. Criteria 7, 8 and 15 were not exercised live and are met by the trusted test run; criterion 16 was checked by reading the docs.

Also checked live: GET /returns/01/print is refused as the docs say (a leading zero is not a valid id). The data created for this review (order 1, invoice 1, returns 1 to 3) is in the sandbox database only.
