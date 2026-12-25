# End to end checks, issue-99 (round 2)

App at http://127.0.0.1:3000, signed in with the admin session from the app log for the API checks (`review http`). The browser was not signed in: the two screenshots show the sign-in page, so they are not evidence of page content.

Setup (API): products 1 (RV2-A, 100.00, tax 20%), 2 (RV2-B, 99.99, tax 0), 3 (RV2-C, 50.00, tax 0); customer 1; orders 1 (draft), 2 (placed), 3 (placed). Invoice 1 for order 3, invoice 2 for order 2.

Per criterion:

- 1, PASS: order 3 at 100.00 net: page Shipping 0.00, Total 120.00; invoice 1 shippingCents 0, totalCents 12000.
- 2, PASS: order 2 at 99.99 net: page Shipping 7.50, Net 107.49, Total 107.49; invoice 2 shippingCents 750, totalCents 10749.
- 3, PASS: draft 1 at 50.00 gives 7.50 (order 2 and 3 show the boundary), then 150.00 goods after adding 100.00: Shipping 0.00, Total 170.00. Removal direction: no remove-line route; covered by test/free-shipping.test.ts 'restores them when a line goes' (passed in test-output.txt).
- 4, PASS: orders 1 and 2 (no invoice): page Shipping matches Total (0.00 / 170.00; 7.50 / 107.49); GET /orders?sort=total and GET /api/orders.csv show the same totals.
- 5, PASS: GET /invoices/1 and /invoices/2 show Shipping 0.00 and 7.50; GET /invoices/1/print and /invoices/2/print show the same rows.
- 6, not exercised in the app: an invoice made before the change cannot be created through the API. Checked by the trusted test run (test/free-shipping.test.ts, test/invoices.test.ts, test/invoice-shipping-migration.test.ts), all passed.
- 7, PASS: invoices 1 and 2 store shippingCents and total = goods net + tax + shipping.
- 8, PASS: POST /api/invoices/1/pay (tok_ok) charged 12000, the invoice total; no shipping added.
- 9, PASS: return 1 of order 3: refundCents 12000 (no shipping); refund set refundedAt; GET /returns/1/print shows Net 100.00, Tax 20.00, Total 120.00, no Shipping row.
- 10, not exercised in the app: documentation. Read in the diff: README.md:10 and docs/api.md:231, :237. test/docs.test.ts passed. Field name per owner answer d-1.
- 11, not exercised in the app for a pre-change invoice (see 6). For an invoiced order (order 3) the page, list and CSV show 120.00, equal to the invoice total. The 7.50 saved on a pre-change invoice is checked by test/free-shipping.test.ts, which passed.

Screenshots (browser, not signed in, sign-in page only): review-e2e-1.png (/orders/1), review-e2e-2.png (/invoices/2).

Failures: none. Passed 8 (criteria 1, 2, 3, 4, 5, 7, 8, 9), failed 0.
