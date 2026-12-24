# Warehouses: choice at order time (issue-42, #42)

## Why

Every order leaves from `Main`, also when only `North` has the goods. The person taking the order needs to choose where the goods of each line come from.

## What changed

Planned, not built yet:

- A migration adds the warehouse of each order line; existing lines get `Main`.
- Adding a line takes an optional `warehouseId` (default `Main`) in the form and the API.
- The order page shows the warehouse of each line.
- Shipping takes each line's stock from that line's warehouse.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh` with tests for the default `Main`, a line in another warehouse, a mixed order, an unknown warehouse and a refused shipment that names the warehouse, and to check the migration on existing data.

## Risk and rollback

The change touches the shipping path and adds a migration. The migration is additive; reverting the code and dropping the column restores shipments from `Main`. Open question for the requester: the parent issue 39 says an order never splits across warehouses, which this change does not follow (see the spec).

## Out of scope

Moving stock between warehouses, the stock report, changing a line's warehouse after it is added, and the automatic choice of a warehouse at placement.
