# End to end review, issue-42 (PR 69)

App at http://127.0.0.1:3000. Its database was empty at the start, so the review created a warehouse `East` (id 2), product REV-A (id 1, Main 10, East 6), customer 1 and orders 1 to 5 through the review commands.

## Live checks (pass)

| # | Criterion | Request or page | Result | Evidence |
|---|---|---|---|---|
| 1 | 1 | Place order 1 (REV-A x4) | pass: placed in East (warehouseId 2) | API answer |
| 1 | 1 | Place order 3 (REV-A x20, no warehouse holds it) | pass: placed in East (fallback) | API answer |
| 2 | 2 | Place order 2 (REV-A x3 and x4 = 7; East holds 6) | pass: placed in Main | API answer |
| 3 | 3 | GET /api/products/1/stock after placing | pass: Main 10, East 6, unchanged | API answer |
| 4 | 4 | Ship order 1 (from East), then stock | pass: East 6 -> 2, Main 10 | API answer, stock read |
| 5 | 5 | Ship order 3 (East holds 2, needs 20) | pass: 409 not_enough_stock, "Not enough stock of REV-A in East: 2 left, 20 needed"; order stays placed | API answer, order list |
| 6 | 6 | Unopened return of 2 pieces of order 1 | pass: East 2 -> 4, Main 10 | 201 answer, stock read |
| 7 | 7 | GET /api/orders | pass: warehouseId and warehouseName on each order; null on drafts and on order 5 (cancelled before placing) | API answer |
| 8 | 8 | /orders/1 (placed) | pass: "Warehouse East", no selector | review-e2e-1.png |
| 8 | 8 | /orders/4 (draft) | pass: "No warehouse chosen until the order is placed", no selector | review-e2e-2.png |
| 9 | 9 | POST /api/orders/4/lines with warehouseId 999999 | pass: 201, line has no warehouse, order warehouseId null | API answer |
| l-1 | 8 | /orders/5 (cancelled before placing) | pass: "None: the order was cancelled before it was placed" | review-e2e-3.png |

## Checked without a live request

- Criterion 10 (no warehouse at all): the API cannot remove warehouses, so this cannot be reproduced live. Checked by reading `src/orders/store.ts:199` and by the trusted test run (order-warehouse.test.ts, passed).
- Criterion 11 (migration 012 backfill): the migration is already applied in this database. Checked by reading `db/migrations/012_order_warehouse.sql:20` and by the trusted migration test (order-warehouse-migration.test.ts, passed).
- Criterion 2, missing stock row counts 0: no live product of that kind was created; covered by the trusted test 'counts a product with no stock row ... as 0' (passed, test-output.txt).
- Criterion 12 (docs): read against the rules in `docs/api.md`, not an app check.

## Result

10 live checks passed, 0 failed. Criteria 1 to 9 were checked live, and criteria 10 and 11 by the trusted test run and the code.
