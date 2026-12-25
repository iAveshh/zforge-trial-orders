# End to end check of issue-99 (free shipping over 100)

App at http://127.0.0.1:3000, health 200 (database and invoice service ok). Requests sent with the admin session cookie from the app log (`review http`). Test data created in the throwaway database: products RV-A (100.00, 0%), RV-B (99.99, 0%), RV-C (100.00, 20%); customer 1; orders 1 to 3; invoices 1 and 2; return 1.

Browser: `review screenshot` saved `review-e2e-1.png` (/orders/3) and `review-e2e-2.png` (/invoices/2). Both show the sign-in page, because the browser session is not signed in. They are not used as evidence; the checks below use the signed-in HTTP responses.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Goods 100.00 net: shipping 0.00, total 100.00 | pass | GET /orders/1 (draft, Shipping 0.00, Total 100.00); invoice 1 shippingCents 0, totalCents 10000 |
| 2 | Goods 99.99 net: shipping 7.50, total 107.49 | pass | GET /orders/2 (Shipping 7.50, Total 107.49); invoice 2 shippingCents 750, totalCents 10749 |
| 3 | Lines added across 100.00 | pass (add) | Order 1 went 100.00 (shipping 0.00) when RV-A was added; order 2 has RV-B 99.99 (7.50). No route removes a line; removal is covered by the test "restores them when a line goes" (passed) |
| 4 | Order without invoice: Shipping row; CSV total equals order total | pass | GET /orders/3 (Shipping 0.00, Tax 20.00, Total 120.00); GET /api/orders.csv row `3,...,draft,,120.00` |
| 5 | Invoice page and printable invoice show the stored shipping | pass | GET /invoices/2 (Shipping 7.50); GET /invoices/1/print (Shipping 0.00) |
| 6 | Pre-change invoice prints 7.50 | not exercised in app | An old invoice cannot be made through the API; covered by tests (invoice-shipping-migration.test.ts, free-shipping.test.ts) |
| 7 | Invoice stores its shipping; total = net + tax + shipping | pass | invoice 1 (0, 10000); invoice 2 (750, 10749) |
| 8 | Payment is for the invoice total | pass | POST /api/invoices/1/pay: payment amountCents 10000 |
| 9 | No shipping on refunds; no tax on shipping; credit note unchanged | pass | POST /api/orders/1/returns refundCents 10000; POST /api/returns/1/refund 10000; GET /returns/1/print has no Shipping row |
| 10 | README and docs/api.md describe the rule and the shipping_cents example | unverified | README.md:55 correct; docs/api.md shows shippingCents (decision d-1) |
| 11 | Invoiced order shows saved shipping on order page, list and CSV | not exercised in app | A pre-change invoice cannot be made through the API; covered by free-shipping.test.ts (passed). The invoiced order 1 CSV total 100.00 matches its invoice |

Totals: 8 passed, 0 failed. Not exercised in the app: 6 and 11 (covered by passing tests); 10 is unverified (decision d-1).
