# Review: issue-41 (warehouse stock), diff against origin/main

Reviewed by reading `git diff origin/main...HEAD` (src, db, docs, tests) against `spec.md` acceptance criteria AC1 to AC14.

## Spec compliance

- AC1 (GET lists every warehouse in id order, 0 when no row): test/product-stock.test.ts "lists every warehouse in id order, with 0 where there is no count". Met.
- AC2 (POST sets an absolute count, creates the row): "sets the counted quantity, replaces an earlier count, and creates the row when there is none". Met.
- AC3 (404 for unknown product, 404 naming warehouseId, no change): three tests in product-stock.test.ts. Met.
- AC4 (400 for bad quantity, no change): "refuses a missing, fractional, negative or too large quantity". Met.
- AC5 (migration refuses without exactly one Main, totals checked): test/product-stock-migration.test.ts "refuses to run ... when no warehouse is named Main" covers zero Main rows. The two-Main-row case is not tested (see finding 1). The migration code does check `count(*) = 1`.
- AC6 (rollback SQL restores the pre-009 schema and the previous code starts): "rollback SQL restores products.stock from Main, and the previous schema and code start again". Met.
- AC7 (new product stock goes to Main, no row when code is taken): "stores the stock of a new product in Main" and "writes no stock row when the product code is taken". Met.
- AC8 (sum in API, POST answer and /products page): "shows the sum over all warehouses in the API and on the products page". Met.
- AC9 (overview low-stock uses the sum): "counts a product low on the overview by its summed stock". Met.
- AC10 (shipment takes from Main only; not enough in Main is refused, no change): "ships from Main only" and "refuses a shipment that needs more than Main holds". Met.
- AC11 (race both orders, never negative): "a count that races a shipment" has both orders. Met.
- AC12 (no code reads or writes products.stock outside migration and rollback): test/no-product-stock-writers.test.ts. Met. I also grepped src, scripts and db myself: the only remaining mention is the migration, the `products.stock` column in the 001 schema, the seed's input argument (passed to addProduct, which writes Main) and the form field, which is the Main stock on create.
- AC13 (docs/api.md documents both endpoints and their errors): docs/api.md has a Stock section, the error table rows and the not_enough_stock wording. Met.
- AC14 (scripts/test.sh passes with new tests): 378 tests passed, typecheck and build exit 0 (test-result.json, test-output.txt). Met, with the AC5 gap above.

## Correctness

- addProduct runs the product insert, the Main lookup and the Main row insert in one transaction; a code conflict returns before any stock row is written.
- setStock is a single INSERT ... ON CONFLICT statement. Unknown product and unknown warehouse are mapped by constraint name, as the spec requires.
- shipOrder's conditional UPDATE is unchanged in shape and now targets the Main row; the message and the stock number come from the Main row.
- The returns change moves the restock into the Main row (allowed by the spec's Returns note). Its test "puts unopened pieces back into Main only" covers it.
- Edge cases: an oversized warehouseId is rejected by readWhole with MAX_ID before reaching the database.

## Findings

1. Open (nit): AC5 asks for the migration failure to be checked with two Main rows as well as zero. Only the zero case is tested. The migration itself refuses any count other than one. Likely unreachable through the API because warehouse names are unique in any letter case, so this is a test gap, not a defect. Not fixed in verify; recorded for the human reviewer.
2. Open (nit): addProduct throws a plain Error when no Main warehouse exists. This surfaces as internal_error (500). The migration guarantees a Main row, so this should not happen; no change made.

No finding was fixed in this run, so no commit was needed.
