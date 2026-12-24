# Warehouses: stock for each warehouse

## Why
Each product had one stock number, so the shop could not say how many pieces were in each warehouse. Stock is now counted per product and per warehouse. Choosing the warehouse of an order is a later change.

## What changed
- A new table `product_stock` (product, warehouse, quantity) from migration `009_product_stock.sql`. The migration refuses to run unless exactly one warehouse is named Main, and it moves each product's existing stock into its Main row. It checks that the totals match and that no stock sits in another warehouse.
- `products.stock` is kept with a default of 0. No code reads or writes it any more.
- New endpoints `GET /api/products/:id/stock` (one entry per warehouse, 0 where there is no count) and `POST /api/products/:id/stock` (sets an absolute count, creating the row when there is none). An unknown product, an unknown warehouse and a bad quantity are refused with the documented errors.
- New products store their stock in Main. The product insert and the Main row are written in one transaction, and a product whose code is taken writes no stock row.
- The `stock` of a product in `GET /api/products`, in the answer of `POST /api/products`, on the `/products` page and in the overview low-stock count is the sum over all warehouses.
- Shipping takes stock from the Main row only. A shipment that needs more than Main holds is refused with `not_enough_stock`, and the message says "in Main".
- Returns put unopened pieces back into the Main row.
- `docs/api.md` documents the two endpoints, the absolute-count behaviour, the race with shipments and the new error cases.

## How verified
Tests run: `bash scripts/test.sh` (type check, then the full test suite) and `npm run build`. Both exit 0, and all tests in the suite pass.
Manual checks: none. The acceptance criteria were checked against the tests named below and against `docs/api.md` by reading.
Not verified:
- The migration failure when two warehouses are named Main is not tested. Only the zero-Main case is tested. The migration code checks for exactly one Main row.
- The production deploy must stop the old application before the new one starts. This is an external step; the repository's scripts do not do it.
- Repository type: web API with a PostgreSQL schema. The API, the migration, the rollback SQL, the pages and the shipment race are covered by tests; no browser check was run by this change.

Acceptance criteria:
- AC1: test/product-stock.test.ts "lists every warehouse in id order, with 0 where there is no count" - passed
- AC2: test/product-stock.test.ts "sets the counted quantity, replaces an earlier count, and creates the row when there is none" - passed
- AC3: test/product-stock.test.ts "answers 404 not_found for an unknown product on GET and POST, and changes nothing" and "answers 404 not_found naming warehouseId for an unknown warehouse, and changes nothing" - passed
- AC4: test/product-stock.test.ts "refuses a missing, fractional, negative or too large quantity with 400, and changes nothing" - passed
- AC5: test/product-stock-migration.test.ts "refuses to run, and creates nothing, when no warehouse is named Main" (zero Main rows) and "gives each product its stock in Main, and no stock in another warehouse" - passed (the two-Main-row case is not verified)
- AC6: test/product-stock-migration.test.ts "rollback SQL restores products.stock from Main, and the previous schema and code start again" - passed
- AC7: test/product-stock.test.ts "stores the stock of a new product in Main, and answers it as a number" and "writes no stock row when the product code is taken" - passed
- AC8: test/product-stock.test.ts "shows the sum over all warehouses in the API and on the products page" - passed
- AC9: test/product-stock.test.ts "counts a product low on the overview by its summed stock" - passed
- AC10: test/product-stock.test.ts "ships from Main only, and leaves another warehouse as it was" and "refuses a shipment that needs more than Main holds, even when another warehouse has enough" - passed
- AC11: test/product-stock.test.ts "ends at the count minus the shipped pieces when the shipment commits last" and "ends at the count when the count commits last, and never goes negative" - passed
- AC12: test/no-product-stock-writers.test.ts "finds no code that reads or writes products.stock in src, db or scripts" - passed
- AC13: docs/api.md, section "Stock" and the error table - passed (checked by reading the document)
- AC14: `bash scripts/test.sh` - passed (the two-Main-row case of AC5 is not covered, see above)

## Risk and rollback
The migration moves existing stock into Main, and the shipment path changes. The forward migration destroys nothing. The rollback is SQL run by hand in one transaction with the old application stopped, followed by a code revert: it restores `products.stock` from the Main rows, drops the default, removes `product_stock` and deletes the migration record. Counts held in warehouses other than Main are lost at rollback; this is accepted because the order-warehouse change has not started using them. Details are in the spec.

## Out of scope
Choosing the warehouse of an order, transfers between warehouses, stock history or movement logs, a product detail endpoint or page, and dropping `products.stock` (a later change).
