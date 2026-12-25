# End to end checks, issue-99 (ai-review, round 3)

App at http://127.0.0.1:3000 (health: 200, database ok, invoice service ok). Checked with `review http` as the admin account from `zforge-work/e2e/app.log`, on data created for this review: products 1 (100.00), 2 (99.99), 3 (100.00 with 20% tax); customer 1; orders 1 to 4; invoices 1 and 2; return 1.

| Criterion | Check | Result |
|---|---|---|
| 1 | GET /orders/1 (100.00 draft): Shipping 0.00; GET /orders/3 (100.00 + tax): Shipping 0.00, Total 120.00; POST /api/orders/3/invoice: shippingCents 0, totalCents 12000 | pass |
| 2 | GET /orders/2 (99.99 placed): Shipping 7.50, Total 107.49; POST /api/orders/2/invoice: shippingCents 750, totalCents 10749 | pass |
| 3 | Adding: draft order 4 with two 99.99 lines: GET /orders/4 Shipping 0.00, Total 199.98. Removing: no remove-line route in the app; trusted test "restores them when a line goes" passed | pass |
| 4 | GET /orders/1 and /orders/2 show a Shipping row matching the total; GET /orders?sort=total and GET /api/orders.csv give the same totals | pass |
| 5 | GET /invoices/1 and /invoices/1/print: Shipping 0.00; GET /invoices/2 and /invoices/2/print: Shipping 7.50 | pass |
| 6 | Not checked live: the app cannot create an invoice before the change. Covered by trusted test results (test-output.txt) | not exercised live |
| 7 | Invoice 1 stores 0 with total 12000; invoice 2 stores 750 with total 10749 | pass |
| 8 | POST /api/invoices/1/pay with tok_ok: payment amountCents 12000, equal to the invoice total | pass |
| 9 | POST /api/orders/3/returns: refundCents 12000 (no shipping); POST /api/returns/1/refund; GET /returns/1/print: no Shipping row | pass |
| 10 | Read README.md line 10 and docs/api.md lines 228 to 237: rule, threshold and shippingCents example. Field name per answer to d-1 | pass (read, not live) |
| 11 | Order 3 invoiced at 0.00: GET /orders/3 Total 120.00 equals the invoice; list and CSV 120.00; print shows 0.00. The 7.50 on goods >= 100.00 is covered by trusted tests only | pass for 0.00; 7.50 case by trusted test |

Browser: `review screenshot` for /orders/3 (review-e2e-1.png) and /invoices/2 (review-e2e-2.png) both show the Sign in page. The screenshot tool sends no session cookie, so these pages were not checked in the browser. They are not counted as passes.

Totals: 8 passed, 0 failed (criteria 1 to 5, 7, 8 and 9 checked live; criterion 10 read from the files).
