# Transfer stock between warehouses in one step

## Why

A van moves goods from one warehouse to another each week, and the app had no way to record that move. The stock counts in the two warehouses then stayed wrong until someone counted by hand. The change adds one call that moves a set quantity of one product from one warehouse to another, in a single database transaction, so the two counts cannot drift apart.

## What changed

- A new endpoint, `POST /api/transfers`, that takes the product, the source warehouse, the destination warehouse and a quantity from 1 to 1,000,000. On success it answers 201 with the moved amount and the count of the product in both warehouses after the move.
- The move is refused, with nothing changed, when the source warehouse holds fewer pieces than requested (409 `not_enough_stock`), when the source and destination are the same warehouse (400), when the destination would pass 1,000,000 pieces (400), and when the product or a warehouse does not exist (404).
- Both rows are locked in warehouse id order, so two opposite transfers of the same product run at the same time without a deadlock. A warehouse with no count yet counts as 0.
- The new route lives in its own module, `src/transfers/`, registered next to the warehouse routes.
- `docs/api.md` has a Transfers section with the body, the answer and the failure rules, and the error table lists the new endpoint.

Shipments still take stock from `Main` only, and no table or migration changed.

## How verified

Automated checks, run on the branch:

- The configured test command (type check, then the full test suite) and the build command both exited 0.
- The transfer tests cover the success path and the counts after the move, the 409 with no change, the same-warehouse and bad-field 400s, the destination cap, the unknown product and warehouse 404s, the no-row-counts-as-0 case, and the concurrency cases.

Acceptance criteria, in order:

- AC1: test/transfers.test.ts, "moves the pieces and answers 201 with the counts after the move" - passed
- AC2: test/transfers.test.ts, "moves the pieces and answers 201 with the counts after the move" - passed
- AC3: test/transfers.test.ts, "answers 409 not_enough_stock naming the product, the source and what is left, and changes nothing" - passed
- AC4: test/transfers.test.ts, "refuses the same warehouse for from and to" - passed
- AC5: test/transfers.test.ts, "refuses bad fields with 400 invalid_input, and changes nothing" - passed
- AC6: test/transfers.test.ts, "answers 400 invalid_input when the destination would pass 1000000 pieces, and changes nothing" - passed
- AC7: test/transfers.test.ts, "answers 404 not_found for an unknown product, and changes nothing" and the unknown fromWarehouseId and toWarehouseId tests - passed
- AC8: test/transfers.test.ts, "counts a source with no row as 0, so a move of 1 answers 409 not_enough_stock" - passed
- AC9: test/transfers.test.ts, the concurrency tests for opposite transfers with rows present and with no rows, and the shipment-and-transfer race - passed
- AC10: manual check of docs/api.md: the Transfers section and the error table rows for invalid_input, not_found and not_enough_stock match the code - passed
- AC11: full test suite passed, and a search of src/ finds no reads or writes of the products.stock column - passed

Manual checks: the diff was read against the spec, and the security review was done by hand (see security.md).

Not verified here: the sandbox deploy and its health check, which run in the deploy stage. No browser or UI check, since the change adds no user interface.

## Risk and rollback

Stock counts are the value at stake. A wrong update would show a false figure to the desk. The move runs in one transaction, the source is checked before anything changes, the destination is capped, and the database keeps counts non-negative.

A transfer can race a shipment from Main or a count of the same product. Whichever commits last wins, which is the rule already documented for counts and shipments.

Rollback: remove the route registration in `src/app.ts`, the `src/transfers/` module, and the Transfers section of `docs/api.md`. No schema change needs reverting. Rows with a 0 count created by a transfer are harmless and can stay.

## Out of scope

- Transfers in transit over several days (no in-transit state, no arrival or cancellation).
- A record of past transfers and a list endpoint for them.
- Changing how shipments choose their warehouse; they still take stock from Main.
- Changes to the product stock count endpoint or to the products.stock column.
- A user interface for transfers.
