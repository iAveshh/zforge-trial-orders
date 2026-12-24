# Warehouses: transfer stock in one step

## Why

A van moves goods from one warehouse to another each week, but the app had no way to record that move. The stock counts in the two warehouses stayed wrong until someone counted by hand. This change adds one call that moves stock of one product from one warehouse to another.

## What changed

- New endpoint `POST /api/transfers` taking `productId`, `fromWarehouseId`, `toWarehouseId` and `quantity`. It moves the pieces in one database transaction and answers 201 with the moved amount and the count of the product in both warehouses after the move.
- A move is refused with nothing changed when the source warehouse holds fewer pieces than requested (409 `not_enough_stock`), when both warehouses are the same (400 `invalid_input`), when the destination would pass 1,000,000 pieces (400 `invalid_input`), or when the product or a warehouse does not exist (404 `not_found`).
- A warehouse with no count of the product counts as holding 0. Rows with 0 are created inside the transaction, in warehouse id order, so opposite transfers do not wait on each other.
- The new module lives in `src/transfers/` and is registered next to the warehouse routes.
- `docs/api.md` has a `## Transfers` section, and `POST /api/transfers` is added to the `invalid_input`, `not_found` and `not_enough_stock` rows of the error table.

Not changed: shipments still take stock from `Main` only, product stock counts are unchanged, and no migration was added.

## How verified

- AC1: `test/transfers.test.ts` "moves the pieces and answers 201 with the counts after the move" - passed
- AC2: `test/transfers.test.ts` "moves the pieces and answers 201 with the counts after the move" - passed
- AC3: `test/transfers.test.ts` "answers 409 not_enough_stock naming the product, the source and what is left, and changes nothing" - passed
- AC4: `test/transfers.test.ts` "refuses the same warehouse for from and to" (input) - passed
- AC5: `test/transfers.test.ts` "refuses bad fields with 400 invalid_input, and changes nothing" and "refuses a string where a number is expected" (input) - passed
- AC6: `test/transfers.test.ts` "answers 400 invalid_input when the destination would pass 1000000 pieces, and changes nothing" - passed
- AC7: `test/transfers.test.ts` "answers 404 not_found for an unknown product, and changes nothing", "... for an unknown fromWarehouseId ...", "... for an unknown toWarehouseId ..." - passed
- AC8: `test/transfers.test.ts` "counts a source with no row as 0, so a move of 1 answers 409 not_enough_stock" - passed
- AC9: `test/transfers.test.ts` "lets opposite transfers of one product run at the same time, with rows that exist, without a deadlock" and "answers both opposite transfers 409 when neither warehouse has a row yet, without a deadlock" - passed
- AC10: manual check of `docs/api.md`: the `## Transfers` section and the three error-table rows match the implemented behaviour - passed
- AC11: full suite (`bash scripts/test.sh`, including `test/no-product-stock-writers.test.ts`) and `npm run build` - passed

Also covered: a shipment and a transfer racing for the same stock in `Main` (`test/transfers.test.ts` "lets a shipment and a transfer race for the same stock in Main: one wins and the totals agree") - passed.

Not verified: no manual run of the live app in a browser. The concurrency tests run against the local test database, not a production-like load.

## Risk and rollback

- Stock counts are the value at stake. Each move runs in one transaction with row locks in warehouse id order, a check on the source quantity before any change, a cap on the destination, and the existing `quantity >= 0` database check.
- Shipments and stock counts keep their current rules. A count or a shipment that commits after a transfer wins, as already documented.
- Rollback: remove the route registration in `src/app.ts`, the `src/transfers/` module and the docs section. No schema change needs reverting. Rows with 0 created by a transfer are harmless and can stay.

## Out of scope

- Transfers that are on the way for days (in transit state, arrival, cancellation).
- A transfer history table or a list endpoint for transfers.
- Changing how shipments choose their warehouse.
- Any user interface for transfers.
