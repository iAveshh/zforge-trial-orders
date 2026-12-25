# End to end check: issue-100 (heavy orders pay 15.00 shipping)

App: http://127.0.0.1:3000, checked with `review http` (api) and `review screenshot` (browser). Requests used the admin session cookie from the app log. Test data was made in the running app's throwaway database: products 1 (30,001 g) and 2 (30,000 g), orders 1 (heavy) and 2 (boundary), invoices 1 and 2, and a return 1 on order 1.

## Criterion by criterion

1. **Shipping rule (AC1): pass.**
   - `review http GET /orders/1`: order 1, goods 30,001 g, shows Shipping 15.00 and Total 27.00.
   - `review http GET /api/orders.csv` and `GET /orders`: order 2, goods 30,000 g, shows total 19.50, which is 7.50 shipping.
2. **Heavy order, not invoiced (AC2): pass.**
   - Order page (`GET /orders/1`): Shipping 15.00, Total 27.00.
   - Order list (`GET /orders`): total 27.00 only, no Shipping column.
   - CSV (`GET /api/orders.csv`): row 1 ends 27.00.
   - Invoice screen (`GET /invoices/1`, after `POST /api/orders/1/invoice`): Shipping 15.00, Total 27.00.
   - Printed invoice (`GET /invoices/1/print`): row Shipping 15.00, Total 27.00.
3. **Heavy order invoiced before the change (AC3): not exercised end to end; passed by test.** The app cannot create an invoice made before the change. The test `test/heavy-shipping.test.ts` "shows the invoice totals everywhere, and prints it with 7.50 shipping" inserts one and passed in the trusted test output.
4. **Invoices made before the change keep their totals (AC4): pass.** Invoice 2 (light order, net 1750 stored): `GET /invoices/2/print` shows Shipping 7.50, Net 17.50, Total 19.50.
5. **Returns refund lines only (AC5): pass.** `POST /api/orders/1/returns` for one piece of order 1 answered 201 with `refundCents` 1200, which is the price plus tax, with no shipping.

## Browser

`review screenshot` for `/orders/1` (review-e2e-1.png) and `/invoices/1` (review-e2e-2.png) both show the sign-in page. The browser has no session, so the pages were not seen in the browser. The same pages were checked by API above, with the session cookie.

## Totals

Passed: 9 (AC1 2, AC2 5, AC4 1, AC5 1). Failed: 0. AC3 is covered by the test, not by this end to end run.
