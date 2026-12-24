# Review

Scope: `git diff origin/main...HEAD` for the code, migration, docs and tests of issue-41 (warehouses: stock per warehouse), checked against `spec.md` acceptance criteria AC1 to AC14.

## Spec compliance
- AC1 to AC4 (stock GET and POST, errors, bounds): `src/products/store.ts` (`listStock`, `setStock`, `readStockCount`) and `src/products/routes.ts`; covered by `test/product-stock.test.ts`.
- AC5 and AC6 (migration and rollback): `db/migrations/009_product_stock.sql`; covered by `test/product-stock-migration.test.ts`.
- AC7 (new product in Main, one transaction): `addProduct` in `src/products/store.ts` uses `inTransaction`; no Main row is written when the code is taken.
- AC8 and AC9 (summed stock in API, page and overview): `COLUMNS` in `src/products/store.ts` and `src/web/overview.ts`.
- AC10 (shipment from Main only): `shipOrder` in `src/orders/store.ts`, conditional `UPDATE product_stock ... AND quantity >= $2`, message says "in Main".
- AC11 (race with shipment): single-statement upsert in `setStock`; both race orders tested.
- AC12 (no code path reads or writes `products.stock`): grep of `src/`, `db/`, `scripts/` shows only the migration and the comment-level references remain. `src/returns/store.ts` was changed from `UPDATE products SET stock` to a Main-row upsert, as the spec's Design requires. Guard test: `test/no-product-stock-writers.test.ts`.
- AC13 (docs): `docs/api.md` has a "Stock" section and the error table rows for both endpoints.
- AC14: `bash scripts/test.sh` passed (378 tests, typecheck), `npm run build` exit 0.

## Correctness
- Parameterised SQL throughout; no string concatenation of input.
- `setStock` checks the product first, so an unknown product wins over an unknown warehouse; a 23503 from the warehouse constraint maps to 404 naming `warehouseId`, the product constraint maps to `not_found` for the product.
- `requireProduct` rejects ids outside `1..MAX_ID` before the query, so an oversized id cannot cause an out-of-range integer error.
- `seed.ts` goes through `addProduct`, so seeded stock lands in the Main row.

## Findings
1. nit, open (not fixed): `addProduct` throws a plain `Error` (500) when no warehouse named Main exists, and `src/returns/store.ts` inserts nothing silently in that case, so returned pieces would be lost. The migration guarantees one Main row at deploy time and the spec does not ask for a guard here. Left as is; a later change that can rename or delete warehouses should add a guard.
2. nit, open (not fixed): the migration's "two Main rows" failure path is not tested, only the zero-Main case. Not changed here; see `pr.md` "Not verified".

No code was changed in this stage, so no commit was needed for the review.
