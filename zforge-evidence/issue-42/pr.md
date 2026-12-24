# Warehouses: choose each order's warehouse at placement

## Why
Every order shipped from `Main`, even when only `North` had the goods, so such an order could not ship. Each order now has one warehouse, chosen when it is placed, and shipping and returns use that warehouse.

## What changed
- Placing an order chooses its warehouse: the first warehouse by name (letter case ignored) that holds the full quantity of every product of the order, counting duplicate lines together and a missing stock row as 0; when none does, the first warehouse by name. Placing reserves no stock and adds no status. With no warehouse at all, placing is refused with `no_warehouse` and nothing changes.
- Shipping takes every line of the order from the order's warehouse, in product order. A shortage is refused with `not_enough_stock`, naming the product code and the warehouse.
- Unopened pieces of a return go back into the order's warehouse.
- Migration `012_order_warehouse` adds `orders.warehouse_id`. It refuses to run unless exactly one warehouse is named `Main`, and gives every placed order `Main`; drafts and orders cancelled before placing keep none.
- Every order answer, the list included, shows `warehouseId` and `warehouseName`. The order page shows the warehouse, or that none is chosen yet for a draft. There is no warehouse selector, and the add-line call is unchanged.
- `docs/api.md` describes the rules and the `no_warehouse` error.

## How verified
Test command `bash scripts/test.sh` (type check, then 533 tests in 38 files): passed. Build `npm run build`: passed. Reviewed the diff by hand and with the reviewer subagent: no blocking finding. Security review: no finding (`security.md`).

Acceptance criteria:
- AC1: test/order-warehouse.test.ts "placing an order chooses its warehouse": "picks the first warehouse by name, letter case ignored, that holds the whole order (East)" - passed
- AC2: test/order-warehouse.test.ts "counts a product with no stock row ... as 0" and "adds up the lines of one product" - passed
- AC3: test/order-warehouse.test.ts "picks the first warehouse by name when none holds the whole order, and reserves nothing" - passed
- AC4: test/order-warehouse.test.ts "ships an order placed from East from East only, and leaves Main as it was" - passed
- AC5: test/order-warehouse.test.ts "refuses a shipment that the warehouse of the order cannot fill, and changes nothing" - passed
- AC6: test/returns-api.test.ts "puts unopened pieces back into the warehouse the order shipped from" - passed
- AC7: test/orders.test.ts (draft and cancelled order show null warehouseId and warehouseName; placed order shows Main) and test/orders-csv.test.ts - passed
- AC8: test/order-page-warehouse.test.ts "shows the warehouse a placed order ships from, and that none is chosen for a draft" and "has no warehouse selector or input" - passed
- AC9: test/orders.test.ts (lines carry no warehouseId) - passed
- AC10: test/order-warehouse.test.ts "refuses to place when there is no warehouse, and changes nothing" - passed
- AC11: test/order-warehouse-migration.test.ts "gives each placed order Main, and leaves the drafts without a warehouse" - passed
- AC12: docs/api.md reviewed by hand against the rules and the error table - passed

Not verified: the migration against a production-sized `orders` table (the backfill locks placed rows while it runs); the deploy sandbox run is the workflow's job after this stage.

## Risk and rollback
- Migration 012 follows 010 and 011 (open changes #65 and #66). Those must be merged first, or migration numbers clash.
- The backfill locks placed rows while it runs; it refuses to run without exactly one `Main`, so no placed order is left without a warehouse.
- Rollback is forward-only: reverting only the code would ship and return placed `North` orders from `Main`, and the stock already taken from `North` would not be restored. Undoing this needs a new migration and a stock correction made by a person.
- The choice reads stock without locking it. If the stock goes before shipping, shipping refuses with `not_enough_stock`, and the order stays placed in its warehouse.
- After deploy, staff must read the warehouse shown on each order: orders that fit `North` now reduce `North`.

## Out of scope
- Mixed orders, a warehouse selector on the add-line form or API, reserving stock at placement, a new order status, transfers and the stock report (other parts of issue 39).
- Changes to prices, tax, invoices or e-mail texts.
