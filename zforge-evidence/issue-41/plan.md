# Plan: warehouses, stock for each warehouse (issue-41)

Spec: `zforge-evidence/issue-41/spec.md` (approved as it stands). Tier: medium. Tasks: 9.
Commands: test `bash scripts/test.sh`, build `npm run build`, install `bash scripts/install.sh`. No formatting step (zforge formats the change's files). The tests run with the local database variables `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`, `ZFORGE_DB_URL`, read from the environment; no service is started here and no value is written down.

Preconditions checked at plan time:
- Migrations 005 to 008 are on the branch (`005_returns.sql`, `006_price_lists.sql`, `007_warehouses.sql`, `008_resend.sql`), so the next number is 009 and there is no gap.
- Grep of `src/`, `db/`, `scripts/` for `stock`: writers of `products.stock` are `src/orders/store.ts:200` (`shipOrder`) and `src/products/store.ts:47` (`addProduct` INSERT names the column). No Returns writer (`UPDATE products SET stock = stock + ...`) exists on this branch. The grep is repeated before the build (task 9).
- Readers: `src/products/store.ts:19-20` (COLUMNS), `src/products/store.ts:23-24` (isLowStock, unchanged), `src/products/routes.ts:54` (list page, reads the product's stock), `src/web/overview.ts:13` (low-stock count), `src/orders/store.ts:205-207` (not_enough_stock message), `src/seed.ts` (passes `stock` to `addProduct`; writes no column itself).
- Delete routes: grep finds none for products or warehouses, so no cascade is needed.
- Review comments on PR 64 could not be read in this run (the GitHub API calls were refused). The plan follows the approved spec only.

Every acceptance criterion of the spec (AC1 to AC14) maps to a task:
AC1, AC2, AC3, AC4 -> task 3. AC5, AC6, AC14 (migration part) -> tasks 1, 2. AC7, AC8, AC9 -> task 4. AC8 (pinned) -> task 5. AC10, AC11 -> task 6. AC12 -> task 7. AC13 -> task 8. AC14 (whole suite and build) -> task 9.

AC5 wording: "fails when there is not exactly one Main warehouse". The migration's DO block checks `= 1`. Only the zero-Main case can be produced by data, because the unique index on `lower(name)` in `db/migrations/007_warehouses.sql` forbids two. Task 1 tests the zero case; the two-Main case is covered by the check's own code, not by a test.

Order: each task leaves the tree green. The new tests of a task are written and run first (they fail), then the code makes them pass.

## Task 1: migration tests (AC5, AC6, AC14)

Files: `test/product-stock-migration.test.ts` (new).

1. Write the failing test first. It creates a fresh database, runs `migrate` on the folder `db/migrations` only up to 007 (copy the first seven files into a temporary folder under `zforge-work/` for this test, or migrate with the folder option used by `test/migrate.test.ts`; follow that file's pattern). It inserts two products with `stock` 5 and 7 and a second warehouse "North". Then it runs 009 and expects:
   - with zero Main rows (rename Main in the test database before 009), 009 fails and `product_stock` does not exist afterwards;
   - the "exactly one" check is covered by the zero-Main case only: the unique index on `lower(name)` in `007_warehouses.sql` makes two Main rows impossible, so the DO block's `= 1` test is not separately reachable by data;
   - on success, every product's `stock` equals its Main row in `product_stock`, and no row exists for another warehouse.
2. The rollback test runs the rollback SQL from `spec.md` "Risks and rollback" verbatim, then checks that `products.stock` holds the Main counts, that `products.stock` has no default, that `product_stock` is gone, and that `schema_migrations` has no `009_product_stock.sql` row. The schema is then the same as before 009 (compare the column list of `products` with the one taken before 009).
   Command: `bash scripts/test.sh`. Expected: the new tests fail (no 009 file yet).

## Task 2: migration 009 (AC5, AC6)

Files: `db/migrations/009_product_stock.sql` (new).

Implement the five steps of the spec, in one file, in this order:
1. DO block: raise unless `SELECT count(*) FROM warehouses WHERE lower(name) = 'main'` is 1.
2. `CREATE TABLE product_stock (product_id integer NOT NULL REFERENCES products(id), warehouse_id integer NOT NULL REFERENCES warehouses(id), quantity integer NOT NULL CHECK (quantity >= 0), PRIMARY KEY (product_id, warehouse_id));` (named constraint `product_stock_warehouse_id_fkey` is the default name PostgreSQL gives; keep the default).
3. `INSERT INTO product_stock (product_id, warehouse_id, quantity) SELECT p.id, w.id, p.stock FROM products p CROSS JOIN warehouses w WHERE lower(w.name) = 'main';`
4. DO block: raise unless `(SELECT coalesce(sum(stock),0) FROM products)` equals `(SELECT coalesce(sum(quantity),0) FROM product_stock)` and `(SELECT count(*) FROM product_stock ps JOIN warehouses w ON w.id = ps.warehouse_id WHERE lower(w.name) <> 'main') = 0`.
5. `ALTER TABLE products ALTER COLUMN stock SET DEFAULT 0;`

Command: `bash scripts/test.sh`. Expected: task 1 tests pass; all other tests still pass.

Commit: `Add product_stock migration (issue-41)`.

## Task 3: stock endpoints (AC1, AC2, AC3, AC4)

Files: `test/product-stock.test.ts` (new); `src/products/store.ts`; `src/products/routes.ts`.

1. Failing tests first, through the HTTP app like `test/warehouses.test.ts`:
   - GET `/api/products/:id/stock` returns `{ stock: [...] }` with one entry per warehouse in id order, each `{ warehouseId, name, quantity }`; a warehouse with no row shows 0.
   - POST `{ warehouseId: 2, quantity: 40 }` answers 200 with `{ warehouseId: 2, name, quantity: 40 }`, replaces an earlier count, and creates the row when none exists.
   - unknown product: GET and POST return 404 `not_found` and change nothing.
   - unknown warehouse: POST returns 404 `not_found`, message contains `warehouseId`, nothing changes.
   - unknown product and unknown warehouse together: 404 for the product (product is checked first).
   - quantity missing, `1.5`, `-1`, `1000001`: 400 `invalid_input`, message contains `quantity`, nothing changes.
   - warehouseId missing, `0`, `2147483648`, `"x"`: 400 `invalid_input`, message contains `warehouseId`.
   - the POST upsert path is a single statement (asserted by the test that a second POST updates rather than fails).
   Command: `bash scripts/test.sh`. Expected: new tests fail.
2. Implement in `src/products/store.ts`:
   - `readStockCount(fields)`: `warehouseId` with `readWhole(fields, 'warehouseId', 'Warehouse', { min: 1, max: MAX_ID })`; `quantity` with `readWhole(fields, 'quantity', 'Quantity', { min: 0, max: 1_000_000 })`.
   - `listStock(pool, productId)`: product existence check (`notFound('Product')` when no row, ids outside 1..MAX_ID also `notFound('Product')`), then `SELECT w.id AS "warehouseId", w.name, coalesce(ps.quantity, 0) AS quantity FROM warehouses w LEFT JOIN product_stock ps ON ps.warehouse_id = w.id AND ps.product_id = $1 ORDER BY w.id`.
   - `setStock(pool, productId, warehouseId, quantity)`: product check first, then one statement `INSERT INTO product_stock (product_id, warehouse_id, quantity) VALUES ($1, $2, $3) ON CONFLICT (product_id, warehouse_id) DO UPDATE SET quantity = EXCLUDED.quantity RETURNING ...`, catch SQLSTATE 23503: constraint `product_stock_warehouse_id_fkey` maps to `notFound('Warehouse')` (message names the warehouse; the `notFound` message reads "Warehouse not found" and the field name `warehouseId` must appear: use `new AppError(404, 'not_found', 'warehouseId names no warehouse')` so the message names `warehouseId`), any other 23503 maps to `notFound('Product')`. Read the name with a join for the answer.
3. Routes in `src/products/routes.ts`: `GET /api/products/:id/stock` and `POST /api/products/:id/stock`, same `:id` handling as the other `:id` routes (`not_found` for ids that are not positive whole numbers, per `docs/api.md`).

Command: `bash scripts/test.sh`. Expected: task 3 tests pass; all other tests still pass.

Commit: `Add per-warehouse stock endpoints (issue-41)`.

## Task 4: addProduct writes Main, summed stock on every product read (AC7, AC8, AC9)

Files: `test/product-stock.test.ts` (extend); `test/low-stock.test.ts` (line 94); `test/seed.test.ts` (line 16); `src/products/store.ts`; `src/web/overview.ts`.

Why in one task: once `addProduct` stops writing `products.stock`, every product read must already sum `product_stock`, or the tree goes red (new products would read 0 and shipments of them would fail). So the summed read and the write path change together.

1. Failing tests first:
   - creating a product with stock 12 stores 12 in the Main row, and the answer (`POST /api/products`) shows `stock` 12;
   - a product insert that conflicts on `code` writes no `product_stock` row (row count before and after is equal), and the `code_taken` error is raised;
   - a product with rows in Main (5) and North (7) shows `stock` 12 in `GET /api/products` and on `/products`; with a reorder level of 10 and Main at 9 and North at 1 the overview counts it as low, and with Main at 9 and North at 4 it does not;
   - `test/low-stock.test.ts:94` (`UPDATE products SET stock = 9 WHERE code = $1`) becomes `UPDATE product_stock SET quantity = 9 WHERE product_id = (SELECT id FROM products WHERE code = $1) AND warehouse_id = (SELECT id FROM warehouses WHERE lower(name) = 'main')`;
   - `test/seed.test.ts:16` (`SELECT sum(stock) FROM products`) becomes `SELECT sum(quantity) FROM product_stock`.
   Command: `bash scripts/test.sh`. Expected: the new tests fail.
2. Implement `addProduct` (`src/products/store.ts:45`): `inTransaction(pool, ...)` from `src/db/pool.ts`. Insert the product without the `stock` column (the default 0 applies). If no row comes back, throw `conflict('code_taken', ...)` (no Main row is written). Otherwise look up the Main id (`SELECT id FROM warehouses WHERE lower(name) = 'main'`), insert the Main row with `product.stock`, and re-read the product with `COLUMNS` in the same client.
3. `COLUMNS` in `src/products/store.ts:19-20` replaces the bare `stock` with `coalesce((SELECT sum(ps.quantity) FROM product_stock ps WHERE ps.product_id = products.id), 0) AS stock`. `isLowStock` stays unchanged.
4. `src/web/overview.ts:13` becomes `(SELECT count(*) FROM products p WHERE p.reorder_level > 0 AND coalesce((SELECT sum(ps.quantity) FROM product_stock ps WHERE ps.product_id = p.id), 0) <= p.reorder_level)`, with the same `reorder_level > 0` rule and `<=` comparison as today.

Command: `bash scripts/test.sh`. Expected: all tests pass.

Commit: `Store new product stock in Main and sum stock on reads (issue-41)`.

## Task 5: product-page and API sum check (AC8)

Files: `test/product-stock.test.ts` (extend).

1. Add a test that `GET /api/products` and `/products` both show the sum across warehouses after a POST to a second warehouse (the summed read itself is in task 4; this task pins it with the stock endpoint, so a later change cannot drop the sum silently). Command: `bash scripts/test.sh`. Expected: passes (the behaviour is in task 4).
2. No code change.

Commit: `Test that product stock is the sum over warehouses (issue-41)`.

## Task 6: shipment takes from Main (AC10, AC11)

Files: `src/orders/store.ts` (lines 198 to 208); `test/orders.test.ts` (new cases); `test/emails.test.ts` (lines 129 and 148-149: its raw SQL product insert gets a Main row; `stockOfProduct` reads the sum of `product_stock` for the product).

1. Failing tests first:
   - shipment with enough Main stock decrements the Main row only; a stock row of another warehouse is unchanged.
   - shipment with more than Main holds is refused with `not_enough_stock`, message says "in Main", and no stock changes, even when another warehouse has enough.
   - race (AC11): with a client holding the row lock on `product_stock` for the Main row (`SELECT ... FOR UPDATE` in a transaction), start a POST and a shipment; commit the POST last and check the value is the POST's value; commit the shipment last and check the value is the POST value minus the shipped quantity; in both orders the quantity is never negative.
   Command: `bash scripts/test.sh`. Expected: new tests fail.
2. Implement in `shipOrder` (`src/orders/store.ts`): `UPDATE product_stock SET quantity = quantity - $2 WHERE product_id = $1 AND warehouse_id = (SELECT id FROM warehouses WHERE lower(name) = 'main') AND quantity >= $2`. The refusal reads the Main quantity with `coalesce((SELECT quantity ... Main row), 0)`, and the message is `Not enough stock of ${code} in Main: ${stock} left, ${quantity} needed`. Lock order stays by product id.

Command: `bash scripts/test.sh`. Expected: all tests pass.

Commit: `Take shipped stock from the Main warehouse (issue-41)`.

## Task 7: guard on products.stock (AC12)

Files: `test/no-product-stock-writers.test.ts` (new).

1. Failing-first: this test is written with the grep pattern `products\.stock|UPDATE products SET stock|INSERT INTO products \([^)]*\bstock\b`, run over `src/`, `db/` and `scripts/`, and it excludes `db/migrations/009_product_stock.sql` and the rollback SQL (the rollback is in `test/product-stock-migration.test.ts`, which is not under the scanned folders). It also allows `db/migrations/001_catalogue.sql` (the column's original definition). Before tasks 4 and 6 it would have found hits; run it after task 6 to confirm.
   Command: `bash scripts/test.sh`. Expected: passes after tasks 4 and 6 (its own red step is the writer pattern hitting `src/orders/store.ts` if run before task 6).
2. No code change is needed beyond tasks 4 and 6.

Commit: `Guard against writes to products.stock (issue-41)`.

## Task 8: API documentation (AC13)

Files: `docs/api.md`.

1. Add a `## Stock` subsection after `## Products` (before `## Customers`): `GET /api/products/:id/stock` returns `{ "stock": [{ "warehouseId", "name", "quantity" }] }` with one entry per warehouse; `POST /api/products/:id/stock` with `{ "warehouseId": 2, "quantity": 40 }` sets the counted quantity (an absolute count, not a delta) and creates the row when there is none; it returns the updated entry. Note the race behaviour: a count that races a shipment may overwrite the shipment's decrement (documented, spec Design).
2. Error table: add `GET /api/products/:id/stock` and `POST /api/products/:id/stock` to the `not_found` row (404; the product, or the warehouse named by `warehouseId`), to the `invalid_input` row (400; `quantity` or `warehouseId`), to the `too_large`, `foreign_origin` rows (the POST), and to the `internal_error` row (the GET and the POST, decided: every route that can answer a 500 is listed). Also `GET /api/products` answers the summed `stock`; mention that under `## Products`.
3. Update the `not_enough_stock` row to say "in Main" (shipment only takes stock from Main).

Command: `bash scripts/test.sh`. Expected: all tests pass (no doc test exists; this is checked by reading the file).

Commit: `Document per-warehouse stock in the API (issue-41)`.

## Task 9: whole check, build and final grep

1. Repeat the grep of `src/`, `db/`, `scripts/` for `products.stock` and `stock` writers after the update of main, because Returns may have landed. Any Returns writer is moved to the Main row of `product_stock` in this change (the spec's Risks, Returns entry).
2. `bash scripts/test.sh`. Expected: all tests pass.
3. `npm run build`. Expected: the build passes.

Commit: none unless task 9's grep finds a writer (then a separate commit `Move stock writers to product_stock (issue-41)`).

## Notes for build and review

- Deploy order (spec Design and Risks): the old application stops before the new one starts. This is an external requirement of the production deploy; the plan does not change `scripts/`.
- Rollback SQL is in the spec, run by hand with the old code stopped.
- `products.stock` is kept; no code reads or writes it after task 6 except the migration and the rollback SQL.
