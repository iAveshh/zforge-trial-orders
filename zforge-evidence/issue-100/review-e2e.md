# End to end checks, issue-100 (PR 116)

The app at http://127.0.0.1:3000 was running. Data was created through the API (two products, two orders, two invoices, one shipment, one return) on the disposable review database.

## Criterion 1: shipping 15.00 above 30,000 g, 7.50 at or below
- Light order 1 (30000 g): GET /orders/1 shows Shipping 7.50, Total 19.50. **Pass**
- Heavy order 2 (30001 g): GET /orders/2 shows Shipping 15.00, Total 27.00. **Pass**

## Criterion 2: uninvoiced heavy order shows 15.00 on the order page, list, CSV and invoice (screen and print)
- GET /orders/2 (uninvoiced): Shipping 15.00, Total 27.00. **Pass**
- GET /orders: total 27.00, no Shipping column. **Pass**
- GET /api/orders.csv: row for order 2 ends 27.00. **Pass**
- After invoicing, GET /invoices/1 shows Shipping 15.00, Total 27.00. **Pass**
- GET /invoices/1/print shows Shipping 15.00, Total 27.00. **Pass**

## Criterion 3: heavy order invoiced before the change keeps its invoice totals
- Not exercised live: the API cannot create an invoice from before the change. Covered by test/heavy-shipping.test.ts ('heavy orders invoiced before the change') and by code reading. Not counted as pass or fail.

## Criterion 4: old invoices keep their stored totals; shipping derived from the stored net
- Invoice 2 (order 1, stored net 1750) prints Shipping 7.50, Total 19.50, using the same derivation. **Pass**

## Criterion 5: returns refund only the lines
- POST /api/orders/2/returns (line 2, quantity 1, unopened) answered 201 with refundCents 1200 (1000 price + 200 tax, no shipping). **Pass**

## Browser
- screenshot review-e2e-1.png (GET /orders/2) shows the sign-in page: the browser had no session. Not counted as a check.
