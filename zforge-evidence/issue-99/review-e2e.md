# End to end: issue-99 (free shipping over 100), round 6

App: http://127.0.0.1:3000 (api and browser). Checked with `review http` as the admin, staff and customer review accounts from the app log. The review database is thrown away, so the test data below was created through the API for this review: customer 1, products 1 to 3 (100.00 with no tax, 99.99 with no tax, 50.00 with 20% tax), orders 1 to 3, invoices 1 and 2, payments 1 and 2, return 1.

| # | Check | Result | Criteria | Evidence |
|---|---|---|---|---|
| 1 | GET /orders/1: draft of 100.00 goods shows Shipping 0.00, Net 100.00, Total 100.00 | pass | 1, 4 | HTTP response, no file |
| 2 | GET /orders/2: draft of 99.99 goods shows Shipping 7.50, Net 107.49, Total 107.49 | pass | 2 | HTTP response, no file |
| 3 | POST /api/orders/2/lines adds 100.00 (goods 199.99); GET /orders/2 shows Shipping 0.00, Total 199.99 | pass | 3 | HTTP response, no file |
| 4 | GET /api/orders.csv: row 2 total 199.99, row 1 total 100.00 | pass | 4 | HTTP response, no file |
| 5 | GET /orders?sort=total: #2 199.99, #1 100.00, count line '2 draft, 0 placed, 0 shipped, 0 cancelled' | pass | 4 | HTTP response, no file |
| 6 | POST /api/orders/1/invoice: shippingCents 0, netCents 10000, totalCents 10000 | pass | 7 | HTTP response, no file |
| 7 | GET /invoices/1 and GET /invoices/1/print: Shipping 0.00, Total 100.00 | pass | 5 | HTTP response, no file |
| 8 | POST /api/invoices/1/pay (tok_ok): payment amountCents 10000 equals the invoice total | pass | 8 | HTTP response, no file |
| 9 | POST /api/orders/3/invoice: shippingCents 750, netCents 5750, taxCents 1000, totalCents 6750; POST /api/invoices/2/pay: amountCents 6750 | pass | 2, 7, 8 | HTTP response, no file |
| 10 | GET /invoices/2/print: Shipping 7.50, Total 67.50 | pass | 5 | HTTP response, no file |
| 11 | POST /api/orders/3/returns: refundCents 6000 (no shipping); GET /returns/1/print: Net 50.00, Tax 10.00, Total 60.00, no Shipping row | pass | 9 | HTTP response, no file |
| 12 | GET /orders/3 (invoiced): Shipping 7.50, Total 67.50 = invoice 2; CSV row 3 = 67.50 | pass | 11 | HTTP response, no file |
| 13 | GET /orders?sort=total after invoicing: 199.99, 100.00, 67.50 (each equal to its invoice or rule total) | pass | 11 | HTTP response, no file |
| 14 | GET /orders/2 (draft, 199.99 goods): Shipping 0.00 | pass | 1, 4 | HTTP response, no file |

Browser: `review screenshot /orders 1` saved `zforge-work/e2e/review-e2e-1.png`. The screenshot shows the sign-in page, because the browser step carries no session cookie. It is not counted as a check. The content checks above were made over HTTP.

Not checked end to end (the app cannot make these, so the trusted tests stand in; they passed in `zforge-evidence/issue-99/test-output.txt`):
- criterion 3, removal direction: the app has no remove-line route; test/free-shipping.test.ts removes the line by SQL.
- criterion 6: an invoice made before this change (stored 750 with goods of 100.00 or more) is made only by test (test/invoices.test.ts, test/invoice-shipping-migration.test.ts).
- criterion 11, pre-change case: test/free-shipping.test.ts ('shows the 7.50 saved with the invoice everywhere' and 'sorts the invoiced order by the 7.50').

Criterion 10 (docs) was checked by reading README.md:55 and docs/api.md:231-237; the field name follows decision d-1.

Totals: 14 passed, 0 failed.
