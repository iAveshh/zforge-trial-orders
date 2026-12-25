# End to end review, issue-100 (PR 116)

The app ran at http://127.0.0.1:3000 (log: zforge-work/e2e/app.log). I signed in with the review admin Cookie from the log and used only `review http`. The database is a throwaway review database. I created test data through the API: products LT-EDGE (30000 g) and HV-EDGE (30001 g), customer 1, orders 1 (light) and 2 (heavy), then invoices, a shipment and a return. No screenshots were taken; the checks are HTTP responses.

## Criterion by criterion

- AC1, rule and boundary: **pass**.
  - Order 1, 30000 g: printed invoice INV-2026-00002 shows Shipping 7.50, Total 19.50 (`GET /invoices/2/print`).
  - Order 2, 30001 g: order page shows Shipping 15.00, Total 27.00 (`GET /orders/2`).
- AC2, heavy order not invoiced: **pass**.
  - `GET /orders/2`: Shipping 15.00, Total 27.00.
  - `GET /orders`: lists 27.00, with no Shipping column.
  - `GET /api/orders.csv`: order 2 at 27.00.
  - `GET /invoices/1`: Shipping 15.00, Total 27.00.
  - `GET /invoices/1/print`: Shipping 15.00, Total 27.00.
- AC3, heavy order invoiced before the change: **pass by test, not live**. The API cannot create a pre-change invoice row, so the passing test `heavy orders invoiced before the change` covers it. Live, the invoiced order's page reads its invoice totals (27.00).
- AC4, old invoices keep their stored totals: **pass**. INV-2026-00002 has stored net 1750 and prints Shipping 7.50 with Total 19.50, with no new column.
- AC5, returns refund lines only: **pass**. Return 1 on order 2 (one piece) gave `refundCents` 1200 (1000 price plus 200 tax), with no shipping.

Totals: 9 checks passed, 0 failed. Checks: AC1 (2), AC2 (5), AC4 (1), AC5 (1). AC3 was checked by the test only.
