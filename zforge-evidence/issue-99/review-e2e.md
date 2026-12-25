# End to end review, issue-99 (round 7)

App: http://127.0.0.1:3000 (started by zforge; invoice service on 127.0.0.1:3100). Requests sent with `review http` and the admin session cookie from `app.log`. Test data made for this review: products 1 to 3 (RA1 100.00 with 20% tax, RB1 99.99 without tax, RC1 10.00 with 20% tax), orders 1 to 4 for customer 1, invoices 1 and 2, payments 1 and 2, return 1.

Browser: `review screenshot /invoices/1` saved `review-e2e-1.png`. It shows the sign-in page, because the screenshot command sends no session cookie. It is not counted as a check. All signed-in pages were checked with `review http` instead.

## Criteria

1. PASS. Order 1 (placed, goods 100.00): GET /orders/1 shows Shipping 0.00, Net 100.00, Total 120.00. Invoice 1: shippingCents 0, totalCents 12000.
2. PASS. Order 3 (draft, goods 99.99): GET /orders/3 shows Shipping 7.50, Total 107.49. Order 4 (goods 10.00): invoice 2 shows Shipping 7.50, Total 19.50, printed on GET /invoices/2/print.
3. PASS (up). Order 3 went from 107.49 (goods 99.99) to 111.99 after adding product C (goods 109.99): CSV row 3 shows 111.99 and shipping 0.00. PASS (down) by test only: the app has no remove-line route; test/free-shipping.test.ts removes the line by SQL and passed.
4. PASS. Order 2 (draft, no invoice): GET /orders/2 Shipping 0.00, Total 111.99. GET /orders?sort=total and GET /api/orders.csv show 111.99 for it.
5. PASS. GET /invoices/2 Shipping 7.50; GET /invoices/2/print Shipping 7.50; GET /invoices/1/print Shipping 0.00, Total 120.00.
6. PASS by test only: the app cannot create an invoice from before the change. test/invoices.test.ts "prints an invoice with stored shipping of 7.50 ... without a totals mismatch" and test/invoice-shipping-migration.test.ts passed.
7. PASS. POST /api/orders/1/invoice: shippingCents 0, total 12000. POST /api/orders/4/invoice: shippingCents 750, total 1950.
8. PASS. POST /api/invoices/1/pay (tok_ok): payment 12000 = invoice total. POST /api/invoices/2/pay: payment 1950 = invoice total.
9. PASS. POST /api/orders/4/returns, then POST /api/returns/1/refund: refundCents 1200 (10.00 goods plus 2.00 tax, no shipping). GET /returns/1/print: Net 10.00, Tax 2.00, Total 12.00, no Shipping row.
10. PASS. README.md line 55 and docs/api.md lines 231 and 237 read on disk, with the rule, the threshold, and shippingCents.
11. PASS. GET /orders/4 (invoiced) Shipping 7.50, Total 19.50 = invoice 2. GET /orders?sort=total lists the invoiced order at 19.50 in its sorted place. Pre-change stored 750 on goods of 100.00 or more: covered by test/free-shipping.test.ts, which passed.

Evidence files: review-e2e-1.png (sign-in page, not counted). Requests and responses are as listed above.

No check failed. The app did not fail to start.
