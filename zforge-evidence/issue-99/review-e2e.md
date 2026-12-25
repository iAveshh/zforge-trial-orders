# End to end review, issue-99 (PR 112)

App: http://127.0.0.1:3000, signed in with the admin session from the app log for API checks. Test data was made through the API in the review database (products 1 to 3, orders 1 to 4, invoices 1 and 2, return 1). Each check is one request, or a set of requests, to the running app.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | GET /orders/1 (100.00 goods, no tax) | pass | Shipping 0.00, Total 100.00 |
| 2 | GET /orders/2 (99.99 goods); POST /api/orders/2/invoice | pass | Shipping 7.50, Total 107.49; invoice shippingCents 750 |
| 3 | Draft order 4: 99.99 line (Shipping 7.50, Total 107.49), then 100.00 line added (Shipping 0.00, Total 199.99) | pass | GET /orders/4 before and after. Removal direction: no remove-line route; covered by test/free-shipping.test.ts (SQL removal), which passed |
| 4 | GET /orders/1; GET /orders?sort=total; GET /api/orders.csv | pass | Order 1 page 0.00 / 100.00; list 199.99, 120.00, 107.49, 100.00; CSV rows agree |
| 5 | GET /invoices/1; GET /invoices/1/print; GET /invoices/2/print | pass | 0.00 on invoice 1, 7.50 on invoice 2 |
| 6 | Pre-change invoice (stored 750, goods >= 100.00) | checked by test | Not reproducible through the API; test/invoices.test.ts and test/invoice-shipping-migration.test.ts passed (test-output.txt) |
| 7 | Invoice creation responses for orders 3 and 2 | pass | invoice 1 shippingCents 0, total 12000; invoice 2 shippingCents 750, total 10749 |
| 8 | POST /api/invoices/1/pay with tok_ok | pass | amountCents 12000 (invoice total), status succeeded |
| 9 | Ship order 3; POST /api/orders/3/returns; POST /api/returns/1/refund; GET /returns/1/print | pass | refundCents 12000, no shipping; print shows Net 100.00, Tax 20.00, Total 120.00, no Shipping row |
| 10 | README.md and docs/api.md read against the spec | pass | Rule and threshold in README.md line 55; shippingCents in docs/api.md; test/docs.test.ts passed |
| 11 | GET /orders/2 and /orders/3 (invoiced), list, CSV, /invoices/2/print | pass | Totals equal invoice totals; stored shipping shown. The pre-change 7.50 case is covered by test/free-shipping.test.ts (passed) |

Screenshot: review-e2e-1.png (GET /orders/2) shows the sign-in page. The browser tool was not signed in, so this screenshot is not evidence for any criterion. It is not counted as a failure; the API checks above cover the pages.

Not exercised here: the pre-change invoice in criteria 6 and 11 needs data the app cannot create now, so it rests on the passing trusted tests.

Notes: the spec names migration 017 for the invoice shipping column, but 017_discount_code.sql already exists; the change uses 018, as pr.md states. This is not a defect in the change.
