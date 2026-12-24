# Review: issue-43 (transfers)

Reviewed by reading `git diff origin/main...HEAD` (src, docs, test) against `zforge-evidence/issue-43/spec.md`.

## Spec compliance

- AC1 (201, counts move by quantity): `test/transfers.test.ts`, "moves the pieces and answers 201 with the counts after the move". Met.
- AC2 (201 body shows ids, quantity and both counts after the move): same test. Met.
- AC3 (409 not_enough_stock, no change): "answers 409 not_enough_stock naming the product, the source and what is left, and changes nothing". Met.
- AC4 (same warehouse, 400): "refuses the same warehouse for from and to" (input test). Met.
- AC5 (bad fields, 400, no change): "refuses bad fields with 400 invalid_input, and changes nothing"; "refuses a string where a number is expected". Met.
- AC6 (destination cap, 400, no change): "answers 400 invalid_input when the destination would pass 1000000 pieces, and changes nothing". Met.
- AC7 (unknown product or warehouse, 404, no change): three tests (unknown product, unknown fromWarehouseId, unknown toWarehouseId). Met.
- AC8 (source with no row counts as 0): "counts a source with no row as 0, so a move of 1 answers 409 not_enough_stock". Met.
- AC9 (opposite transfers, no deadlock, totals unchanged): two concurrency tests, rows existing and rows absent, plus a shipment/transfer race. Met.
- AC10 (docs/api.md): `## Transfers` section added; `POST /api/transfers` added to the invalid_input, not_found and not_enough_stock rows. Met.
- AC11 (existing tests pass, no code touches `products.stock`): `bash scripts/test.sh` exit 0, 34 files / 524 tests passed; `test/no-product-stock-writers.test.ts` passed. Met.

## Correctness

- Insert order and lock order are both ascending by warehouse id, as the spec requires.
- The source check runs before the destination cap, as the spec requires.
- Foreign-key violations are mapped by constraint name: a product FK gives 404 `not_found`, a warehouse FK gives 404 with a message naming the warehouse field.
- All SQL is parameterised. The warehouse and product codes in the 409 message are read from the database.
- Every failure path throws before the UPDATEs, so the transaction rolls back and nothing changes.

## Code quality

- No dead code found; every new export is used.
- No unrelated changes: the diff touches the new module, `src/app.ts` (one import and one spread), docs and tests.
- No dependency changes.

## Open items

- None blocking. No finding was fixed in code, so no commit was needed for this review.
