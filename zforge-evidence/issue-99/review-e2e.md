# End to end: issue-99 (free shipping over 100), ai-review round 8

App: http://127.0.0.1:3000, checked with `review http` (api, signed in as the review admin) and `review screenshot`. Test data made in the review database: products REV-A (100.00, 20%), REV-B (99.99, 0%), REV-C (0.01, 0%); draft orders 1 to 3 for customer 1; orders 1 to 3 placed; invoices INV-2026-00001 to 00003; invoice 1 paid; order 1 shipped, returned and refunded.

Note on screenshots: `review screenshot` opens the browser signed out, so `review-e2e-1.png` (GET /orders/2) shows the sign-in page, not the order. The page checks below come from `review http` responses with the admin session.

| # | Result | Evidence |
|---|---|---|
| 1 | pass | GET /orders/1 (Shipping 0.00, Total 120.00); POST /api/orders/1/invoice (shippingCents 0, totalCents 12000) |
| 2 | pass | GET /orders/2 (Shipping 7.50, Total 107.49); POST /api/orders/3/invoice (shippingCents 750, totalCents 10749); GET /invoices/3 and /invoices/3/print show 7.50 |
| 3 | pass | POST /api/orders/2/lines adds REV-C; GET /api/orders.csv row 2 changes 107.49 to 100.00. Removal direction: test/free-shipping.test.ts passed (test-output.txt) |
| 4 | pass | Drafts 1 and 2 (no invoice) matched in the page and CSV; invoiced lists matched their invoices |
| 5 | pass | GET /invoices/3 (Shipping 7.50); GET /invoices/3/print (7.50); GET /invoices/1/print (0.00) |
| 6 | pass | No pre-change invoice can be made in the app now; passing tests cover it (invoices.test.ts; invoice-shipping-migration.test.ts) |
| 7 | pass | Invoices 1 to 3 store shippingCents 0, 0, 750 with totals matching goods, tax and shipping |
| 8 | pass | POST /api/invoices/1/pay (tok_ok): payment amountCents 12000 = invoice total |
| 9 | pass | Return of order 1: refundCents 12000 (no shipping); refund 200; GET /returns/1/print has no Shipping row |
| 10 | pass | README.md line 10 and docs/api.md (invoice example with shippingCents; d-1 answer); test/docs.test.ts passed |
| 11 | pass | GET /orders/3 (7.50, total 107.49 = invoice 3); sort=total list; CSV rows match invoices 1 to 3. Pre-change case: test/free-shipping.test.ts passed |

Totals: 11 passed, 0 failed.

Requests sent: POST /api/products (3), POST /api/orders (3), POST /api/orders/:id/lines (4), GET /orders/1, /orders/2, /orders/3, /orders?sort=total, /invoices/3, /invoices/3/print, /invoices/1/print, /returns/1/print, GET /api/orders.csv (2), POST /api/orders/:id/place (3), POST /api/orders/:id/invoice (3), POST /api/invoices/1/pay, POST /api/orders/1/ship, POST /api/orders/1/returns, POST /api/returns/1/refund, one browser screenshot.
