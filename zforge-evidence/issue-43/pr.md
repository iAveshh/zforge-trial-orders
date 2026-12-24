# Warehouses: transfer stock in one step

## Why

Goods move from one warehouse to another each week, but the application had no way to record the move, so the stock counts in the two warehouses stayed wrong until someone counted by hand. A single call now moves the stock in one step.

## What changed

- New `POST /api/transfers`. It takes `productId`, `fromWarehouseId`, `toWarehouseId` and `quantity` (1 to 1,000,000), and moves that many pieces of the product from the source warehouse to the destination warehouse in one database transaction.
- On success it answers 201 with the moved amount and the count of the product in both warehouses after the move.
- It refuses the move, with nothing changed, when the source holds fewer pieces than requested (409 `not_enough_stock`), when the source and destination are the same warehouse (400), when the destination would pass 1,000,000 pieces (400), and when a product or warehouse does not exist (404).
- Rows are inserted and locked in ascending warehouse id order, so two opposite transfers of the same product cannot deadlock, even when neither warehouse has a count yet.
- `docs/api.md` has a new `## Transfers` section, and the error table lists the new call under `invalid_input`, `not_found` and `not_enough_stock`.
- No schema change and no migration. Shipments still take stock from `Main` only.

## How verified

Commands run: `bash scripts/test.sh` (type check and the full test suite) and `npm run build`. Both passed.

- AC1: test/transfers.test.ts, "moves the pieces and answers 201 with the counts after the move" - passed
- AC2: test/transfers.test.ts, "moves the pieces and answers 201 with the counts after the move" - passed
- AC3: test/transfers.test.ts, "answers 409 not_enough_stock naming the product, the source and what is left, and changes nothing" - passed
- AC4: test/transfers.test.ts, "refuses the same warehouse for from and to" - passed
- AC5: test/transfers.test.ts, "refuses bad fields with 400 invalid_input, and changes nothing" and "refuses a string where a number is expected" - passed
- AC6: test/transfers.test.ts, "answers 400 invalid_input when the destination would pass 1000000 pieces, and changes nothing" - passed
- AC7: test/transfers.test.ts, "answers 404 not_found for an unknown product, and changes nothing", "answers 404 not_found for an unknown fromWarehouseId, and changes nothing" and "answers 404 not_found for an unknown toWarehouseId, and changes nothing" - passed
- AC8: test/transfers.test.ts, "counts a source with no row as 0, so a move of 1 answers 409 not_enough_stock" - passed
- AC9: test/transfers.test.ts, "lets opposite transfers of one product run at the same time, with rows that exist, without a deadlock" and "answers both opposite transfers 409 when neither warehouse has a row yet, without a deadlock" - passed
- AC10: manual check of docs/api.md: the Transfers section, the 201 answer and the error table rows - passed
- AC11: the full test suite, including test/no-product-stock-writers.test.ts - passed

Not verified: behaviour under sustained production load, and the sandbox deploy check, which runs after this stage.

## Risk and rollback

Stock counts are what the call changes. A wrong update would show a false count to the desk. The protections are one transaction, row locks in a fixed order, the source check before any change, the destination cap, and the existing `quantity >= 0` database check. Rollback is removing the route registration, the `src/transfers` module and the docs section. Rows with a count of 0 that a transfer may create are harmless and can stay.

## Out of scope

- Transfers that are on the way for days (in-transit state, arrival, cancellation).
- A transfer history table or list endpoint.
- Changing how shipments choose their warehouse.
- Changes to product stock counts or to the unused `products.stock` column.
- A user interface for transfers.
