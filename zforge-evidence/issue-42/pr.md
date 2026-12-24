# Warehouses: one warehouse for each order

## Why

Every order left from `Main`, also when only another warehouse had the goods, so such an order could not ship. Each order now gets one warehouse when it is placed, and shipping and returns use that warehouse.

## What changed

Planned, not built yet:

- Migration `012_order_warehouse.sql` adds the warehouse of an order. Placed orders get `Main`; drafts have none.
- Placing an order picks the first warehouse by name that holds everything, else the first by name. Placing reserves nothing.
- Shipping takes every line from the order's warehouse. A refusal stays `not_enough_stock` and names that warehouse.
- Unopened returns go back into the order's warehouse.
- The order API and the order page show the warehouse. No selector is added.
- `docs/api.md` is corrected for the stock, placement, refusal and returns rules.

## How verified

Not built yet. The plan is to run the test script, which covers the placement choice, shipment and refusal from another warehouse, returns to another warehouse, the migration backfill, and two shipments from one warehouse. The full picture is written at verify.

## Risk and rollback

The migration is forward-only: reverting the code alone would ship and return placed orders from `Main` while stock already taken from another warehouse is not restored. The backfill locks placed order rows while it runs. Migration 012 must come after migrations 010 and 011, which belong to two open changes that must merge first.

## Out of scope

- Choosing a warehouse per line, mixed orders and a warehouse selector on the add-line form.
- Moving stock between warehouses and the stock report.
- Reserving stock at placement and any new order status.
