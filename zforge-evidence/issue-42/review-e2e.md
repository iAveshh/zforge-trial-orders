# End to end review, issue-42 (PR 69)

The app was running at http://127.0.0.1:3000 (zforge's start log in zforge-work/e2e/app.log). It started with an empty database. Data created through the API for the checks: warehouse East (id 2), products E2E-A (id 1) and E2E-B (id 2), customer 1, orders 1 to 7.

Requests sent with `review http`, in order: warehouses, products, customers, stock, orders, lines (one with a stray `warehouseId`), place, ship, returns, and the order pages `/orders/3`, `/orders/4`, `/orders/6`, `/orders/7`. Screenshots: `review-e2e-1.png` (order 4, placed from East) and `review-e2e-2.png` (order 7, draft).

## Criteria

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Placement picks the first warehouse by name that holds all | pass | Order 2 (A x4, East holds 6) placed in East; order 5 (B x5, no holder) placed in East; order 1 placed in Main |
| 2 | Lines of one product add up; no stock row counts 0 | pass | Order 1 (A x3 + A x4 = 7, East 6) placed in Main; order 3 (B x1, East has no row) placed in Main |
| 3 | Placing changes no stock; status `placed` | pass | Stock of A and B unchanged after placing orders 1 and 5; status `placed` with no fallback refusal |
| 4 | Shipping takes from the order's warehouse only | pass | Order 2 shipped from East: A East 6 to 2, Main stays 10 |
| 5 | Shortage in the order's warehouse gives 409 `not_enough_stock` | pass | Order 4 shipped from East: 409 "Not enough stock of E2E-A in East: 2 left, 4 needed"; order still `placed`; stock unchanged |
| 6 | Unopened returns go to the order's warehouse | pass | Return of 2 unopened pieces of order 2: East 2 to 4, Main stays 3 |
| 7 | `warehouseId` and `warehouseName` on every order answer | pass | GET /api/orders: draft 7 and cancelled-before-placing 6 show nulls; placed and shipped orders show their warehouse |
| 8 | Order page shows the warehouse; no selector | pass | GET /orders/4 "Warehouse East"; GET /orders/7 "No warehouse chosen until the order is placed"; no warehouse input on either page; review-e2e-1.png, review-e2e-2.png |
| 9 | Add-line call takes no warehouse | pass | POST lines with `warehouseId` 999999 answered 201; the line has no warehouse field |
| 10 | No warehouse at all gives `no_warehouse` | not run live | The API has no way to remove warehouses. Checked by code (store.ts:199) and the trusted test run |
| 11 | Migration 012: placed orders get Main, drafts none | pass (live part) | Placed orders 1 and 3 show Main, shipment of order 3 took from Main; draft 7 null. The backfill is checked by the migration test in the trusted run |
| 12 | `docs/api.md` states the rules and the `no_warehouse` row | not run live | Read in docs/api.md (lines 29, 39, 46, 54-55, 63, 67) |

Counts: 10 checks passed live (criteria 1 to 9 and 11), 0 failed. Criteria 10 and 12 were checked by reading the code, the docs and the trusted test run.

Open items for a person (decisions in findings.json): the ticket's per-line criteria versus the one-warehouse-per-order spec (d-1), and the spec's Open questions wording (d-2).
