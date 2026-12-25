# End to end checks, issue-100 (PR 116)

The app at http://127.0.0.1:3000 was running. The review database was empty, so this review created its own data through the API, signed in as the review admin: two products (30,000 g and 30,001 g), two draft orders with one line each (customer 1), both placed (warehouse Main), both invoiced (INV-2026-00001 for the heavy order, INV-2026-00002 for the light one), the heavy order shipped, and one unopened piece of it returned. No browser screenshot was taken: the browser has no session, so it cannot show the signed-in pages.

## Criterion 1: shipping 15.00 above 30,000 g, 7.50 at or below
- GET /orders/1 (light, 30,000 g): Shipping 7.50, Total 19.50. **Pass**
- GET /orders/2 (heavy, 30,001 g): Shipping 15.00, Total 27.00. **Pass**

## Criterion 2: uninvoiced heavy order shows 15.00 on the order page, list, CSV and invoice (screen and print)
- GET /orders/2 before invoicing: Shipping 15.00, Total 27.00. **Pass**
- GET /orders: total 27.00 for order 2, no Shipping column. **Pass**
- GET /api/orders.csv: row for order 2 ends 27.00. **Pass**
- GET /invoices/1 (screen): Shipping 15.00, Total 27.00. **Pass**
- GET /invoices/1/print: Shipping 15.00, Total 27.00. **Pass**

## Criterion 3: heavy order invoiced before the change keeps its invoice totals
- Not exercised live: the API cannot create an invoice from before the change. Checked by code and by test/heavy-shipping.test.ts ('heavy orders invoiced before the change'), which passed in the trusted run. Not counted as pass or fail.

## Criterion 4: old invoices keep their stored totals; shipping derived from the stored net
- GET /invoices/2/print (light order, stored net 1750): Shipping 7.50, Total 19.50, derived from the stored net. **Pass**

## Criterion 5: returns refund only the lines
- POST /api/orders/2/returns (line 2, quantity 1, unopened) answered 201 with refundCents 1200 (1000 price + 200 tax, no shipping). **Pass**

## Totals
Passed 9, failed 0 (criterion 3 not exercised live).
