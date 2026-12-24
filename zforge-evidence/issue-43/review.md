# Review: transfers (issue-43)

Scope: the diff against origin/main, excluding evidence folders. Files: `src/transfers/input.ts`, `src/transfers/routes.ts`, `src/transfers/store.ts`, `src/app.ts` (route registration), `docs/api.md` (Transfers section and error table), `test/transfers.test.ts`.

## Spec compliance

- AC1 (move 10 from warehouse 1 to warehouse 2, 201): `transferStock` subtracts from the source row and adds to the destination row in one transaction. Test: `test/transfers.test.ts`, "moves the pieces and answers 201 with the counts after the move".
- AC2 (201 body shows productId, from/to warehouses, quantity, counts after the move): the result object returns `from` and `to` read in the same transaction. Same test.
- AC3 (409 not_enough_stock, nothing changes): checked before any update, inside the transaction. Test: "answers 409 not_enough_stock naming the product, the source and what is left, and changes nothing".
- AC4 (same warehouse gives 400 invalid_input): `readTransfer` refuses equal ids before any database call.
- AC5 (quantity and field validation, 400): `readWhole` with min 1 and max 1,000,000 for quantity, and the id bounds for the ids. Test: "refuses bad fields with 400 invalid_input, and changes nothing" in `test/transfers.test.ts`, plus "refuses a string where a number is expected" and "refuses the same warehouse for from and to" at the input level.
- AC6 (destination cap, 400, nothing changes): `countOf(toWarehouseId) + quantity > MAX_QUANTITY` is checked before the updates. Test: "answers 400 invalid_input when the destination would pass 1000000 pieces, and changes nothing".
- AC7 (unknown ids, 404 not_found): the insert in step 1 fails on the foreign keys; the constraint name is mapped to 404. Tests: unknown product, unknown fromWarehouseId, and the order of checks ("checks the source first").
- AC8 (no row counts as 0, so 409): `countOf` defaults to 0. Test: "counts a source with no row as 0, so a move of 1 answers 409 not_enough_stock".
- AC9 (opposite transfers do not deadlock; total unchanged): rows are inserted and locked in ascending warehouse id order. Tests: the three concurrency tests in `test/transfers.test.ts`, including the case where neither row exists yet and the shipment/transfer race.
- AC10 (docs): `docs/api.md` has a `## Transfers` section with the body, the 201 answer and the failures; the error table lists `POST /api/transfers` under `invalid_input`, `not_found` and `not_enough_stock`.
- AC11 (existing tests pass; no code reads or writes `products.stock`): the full suite passed (34 files, 524 tests, see test-output.txt). A grep of `src/` for `products.stock` found no matches.

## Correctness

- The FK-violation mapping checks the constraint name, so a product miss and a warehouse miss map to different messages. Both map to 404.
- The `not_enough_stock` message is built from database rows that exist after the lookups inside the transaction. The lookups cannot return undefined because the rows were just locked or inserted.
- The concurrency test for "neither row exists yet" relies on the insert order; the implementation inserts `low` before `high`.
- No dead code found. Helpers (`countOf`, `afterOf`, `isForeignKeyViolation`) are each used.

## Code quality

- No unrelated changes in the diff. `package.json` and the migrations are untouched.
- The route follows the layout of `src/warehouses/` as the spec asks.

## Findings

None. No code change was needed, so nothing was committed in this run.
