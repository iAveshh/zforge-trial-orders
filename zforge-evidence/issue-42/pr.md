# Warehouses: one warehouse for each order

## Why

Every order left from `Main`, also when only another warehouse had the goods, so such an order could not ship. Each order now gets one warehouse when it is placed, and shipping and returns use that warehouse.

## What changed

- Migration `012_order_warehouse.sql` adds the warehouse of an order. Placed orders get `Main`, the warehouse shipments took from until now; drafts and orders cancelled before placing have none. The migration refuses to run unless exactly one warehouse is named `Main`.
- Placing an order picks the first warehouse by name, letter case ignored, that holds the full quantity of every product of the order (lines of one product added up). When none does, it picks the first by name. The order stays `placed` and waits there. Placing reserves no stock.
- Shipping takes every line from the order's warehouse, in product order. A shortage is still refused with `not_enough_stock` (409), and the message names the product, the warehouse, the stock left and the amount needed.
- Unopened pieces of a return go back into the warehouse the order shipped from. Damaged pieces do not go back into stock.
- The order API (single orders and the list) shows `warehouseId` and `warehouseName`, both `null` until the order is placed. `POST /api/orders/:id/place` can answer 409 `no_warehouse` when there is no warehouse at all.
- The order page shows the warehouse. A draft says no warehouse is chosen until it is placed, and a cancelled order that was never placed says so. No warehouse selector is added, and the add-line call is unchanged.
- `docs/api.md` states the placement, shipment, refusal and return rules and the `no_warehouse` row.

## How verified

Ran in the verify stage: `bash scripts/test.sh` (type check and the full test suite) and `npm run build`. Both exited 0, and every test passed. The test output and result are in the evidence folder.

Acceptance criteria, against the spec:

- AC1: test/order-warehouse.test.ts "placing an order chooses its warehouse", "picks the first warehouse by name, letter case ignored, that holds the whole order" - passed
- AC2: test/order-warehouse.test.ts "adds up the lines of one product before it compares them with the stock" and "counts a product with no stock row in a warehouse as 0 there" - passed
- AC3: test/order-warehouse.test.ts "picks the first warehouse by name when none holds the whole order, and reserves nothing" - passed
- AC4: test/order-warehouse.test.ts "ships an order placed from East from East only, and leaves Main as it was" - passed
- AC5: test/order-warehouse.test.ts "refuses a shipment that the warehouse of the order cannot fill, and changes nothing"; test/product-stock.test.ts "refuses a shipment the order warehouse cannot fill, even when Main has enough" - passed
- AC6: test/returns-api.test.ts "puts unopened pieces back into the warehouse the order shipped from, and leaves Main as it was" - passed
- AC7: test/orders.test.ts "shows the warehouse of an order, null until one is set, in the placed and list answers" - passed
- AC8: test/order-page-warehouse.test.ts "shows the warehouse a placed order ships from, and that none is chosen for a draft" and "has no warehouse selector or input on a draft or a placed order" - passed
- AC9: test/orders.test.ts "ignores a warehouse sent with a line: the line takes no warehouse" - passed
- AC10: test/order-warehouse.test.ts "refuses to place when there is no warehouse, and changes nothing" - passed
- AC11: test/order-warehouse-migration.test.ts "gives each placed order Main, and leaves the drafts without a warehouse" - passed
- AC12: manual check of the `docs/api.md` diff against the rules in criteria 1, 4, 5, 6 and 7 and the `no_warehouse` row - passed

Review (review.md): no defect found. The earlier finding about the cancelled-order page text is fixed in the code. Security review (security.md): no finding.

Not verified: the migration against a production database that has placed orders (the migration test uses a test database); the deploy, which runs in the deploy stage; placement under concurrent shipments (placement reads stock without a lock, by design; shipment re-checks and refuses).

## Risk and rollback

The migration is forward-only. Reverting only the code would ship and return placed orders from `Main` while stock already taken from another warehouse is not restored, so undoing this change needs a new forward migration and a stock correction made by a person. The backfill locks placed order rows while it runs. Migration 012 must come after migrations 010 and 011, which belong to two open changes that must merge first.

Behaviour change: orders placed after this change that fit another warehouse take stock from that warehouse, not from `Main`. Staff must read the warehouse shown on each order.

Open for the approver: the ticket asks for a warehouse on each order line, with mixed orders; the approved spec chooses one warehouse per order, as the requester settled. Please confirm that the spec replaces the ticket's per-line criteria.

## Out of scope

- Choosing a warehouse per line, mixed orders, and a warehouse selector on the add-line form or in the add-line API.
- Moving stock between warehouses (a transfer) and the stock report.
- Reserving stock at placement and any new order status.
