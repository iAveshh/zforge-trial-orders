# Warehouses: transfer stock in one step (issue-43)

## Why

Goods move from one warehouse to another each week, but the application has no way to record the move, so the counts stay wrong. A single transfer call moves the stock in one step.

## What changed

Planned: a new `POST /api/transfers` route that moves a product's stock from one warehouse to another in one transaction, refuses a move the source cannot cover (409 `not_enough_stock`) and a move from a warehouse to itself, and is documented in `docs/api.md`. No schema change.

## How verified

Not built yet. The plan is to test the success path and the resulting counts, the refusals (no change on failure), unknown ids, bad input, and two opposite transfers at the same time, then run `bash scripts/test.sh` and `npm run build`.

## Risk and rollback

Stock counts are changed by the new call, so the transaction, row locks and the existing `quantity >= 0` check protect them. No migration: rollback is removing the route, its module and the docs section.

## Out of scope

Transfers on the way for days (in-transit state), a transfer history record or list, shipment warehouse choice, and any user interface.
