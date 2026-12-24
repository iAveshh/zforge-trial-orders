# Plan: mark low-stock products (issue-5)

Tier: medium. Spec: zforge-evidence/issue-5/spec.md (the approved spec). Commands: tests `bash scripts/test.sh` (type check, then `vitest run`); build `npm run build`; install `bash scripts/install.sh`.

Test setup facts (checked in test/helpers/app.ts, test/helpers/database.ts, vitest.config.ts): `startApp()` gives each test file its own freshly created and migrated database, so a file's product rows and counts are its own. No `fileParallelism` setting is changed, and no test file shares a database with another. Within one file the single `startApp()` in `beforeAll` is shared by its tests, so the new file uses unique product codes per test and never asserts on rows it did not create. The database address comes from `databaseUrl()` in `src/db/url.ts`, which reads `DATABASE_URL` first and then `ZFORGE_DB_URL`. The code does not read `ZFORGE_DB_HOST` or `ZFORGE_DB_PORT` directly, so the plan uses only the address that `databaseUrl()` returns. Nothing hard-codes the address, and the plan never starts a service.

No test in `test/` reads the overview page or its `dt`/`dd` markup (checked by search), so adding a `dt`/`dd` pair does not break an existing test. The `dd` pattern in `test/orders.test.ts` belongs to the order summary, not the overview.

Stock and reorder level have no update endpoint for products. Stock changes in production through `src/orders/store.ts` (line 150: `UPDATE products SET stock = stock - $2`). Criterion 5 is tested by changing the row with the same kind of SQL statement through `app.db.pool`, then reading `/products` and `/` again. This shows the pages read the current values with no other step. It does not exercise the order path; that path is not changed by this issue.

## Task 1: predicate `isLowStock` (criteria 1, 2, 3)

Files: `test/low-stock.test.ts` (new), `src/products/store.ts`.

1. Write the failing unit test in `test/low-stock.test.ts`: import `isLowStock` from `../src/products/store.js` and assert: true for stock 5 with reorder level 5; true for stock 0 with reorder level 5; false for stock 6 with reorder level 5; false for stock 0 with reorder level 0 (criterion 3).
   - Command: `bash scripts/test.sh`. Expected: fails, because `isLowStock` is not exported yet (type check error in `npm run typecheck` or failing assertions).
2. Implement in `src/products/store.ts`: `export function isLowStock(product: Pick<Product, 'stock' | 'reorderLevel'>): boolean { return product.reorderLevel > 0 && product.stock <= product.reorderLevel; }`.
   - Command: `bash scripts/test.sh`. Expected: passes, including all existing tests.

## Task 2: marker on the products page (criteria 1, 2, 3)

Files: `src/products/routes.ts`, `test/low-stock.test.ts`.

1. Add integration tests to `test/low-stock.test.ts`, using `startApp` from `./helpers/app.js` in `beforeAll` and `app.stop()` in `afterAll`, with products created through `POST /api/products`:
   - `LOW-A`, name `Low item`, stock 2, reorder level 2: its `<tr>` in `GET /products` contains `Low stock`;
   - `LOW-B`, stock 9, reorder level 2: its `<tr>` does not contain `Low stock`;
   - `LOW-C`, stock 0, reorder level 0: its `<tr>` does not contain `Low stock`.
   - A row is found as the substring from the last `<tr>` before the unique code up to the next `</tr>`.
   - Command: `bash scripts/test.sh`. Expected: the new assertions fail (no marker yet); the Task 1 tests still pass.
2. Read `src/web/html.ts` (confirmed: a `false` value renders as empty text, and an `Html` value is inserted unescaped). In `src/products/routes.ts`, import `isLowStock` from `./store.js` and change the name cell to `<td class="name">${product.name}${isLowStock(product) ? html\` Low stock\` : ''}</td>`. Rows that are not low add nothing. The add-product form is untouched.
   - Command: `bash scripts/test.sh`. Expected: passes.

## Task 3: overview count (criteria 4, 5)

Files: `src/web/overview.ts`, `test/low-stock.test.ts`.

1. Add integration tests in the same file (same `startApp`):
   - Before Task 3's changes, the file's database already holds `LOW-A` from Task 2, so the overview is not 0. Do not assume a literal value: assert that `GET /` shows the `Low stock` value equal to the count computed from `GET /api/products` with the rule `reorderLevel > 0 && stock <= reorderLevel`, which is independent of the SQL.
   - Create `LOW-D` (stock 1, reorder 3) and `LOW-E` (stock 0, reorder 0). Assert `GET /` `Low stock` value equals the count computed from `GET /api/products` with the same rule, and that it equals the number of `Low stock` rows on `GET /products`. This is the consistency check between the page and the overview (spec Design).
   - Criterion 5: update `LOW-D` with `app.db.pool.query('UPDATE products SET stock = 9 WHERE code = $1', ['LOW-D'])`; assert `GET /` drops by one, `LOW-D`'s row no longer contains `Low stock`. Then `UPDATE products SET reorder_level = 9 WHERE code = $1` for `LOW-D`; assert the overview rises by one and the row shows `Low stock` again.
   - Extract the overview value with the pattern `/<dt><a href="\/products">Low stock<\/a><\/dt>\s*<dd>(\d+)<\/dd>/` (whitespace-tolerant, so template spacing does not matter).
   - Command: `bash scripts/test.sh`. Expected: fails (no `Low stock` entry yet).
2. In `src/web/overview.ts`, add to the counts query: `(SELECT count(*) FROM products WHERE reorder_level > 0 AND stock <= reorder_level) AS low_stock`. Add the entry right after the `Products` pair: `<dt><a href="/products">Low stock</a></dt> <dd>${counts.low_stock}</dd>`.
   - Command: `bash scripts/test.sh`. Expected: passes.

## Task 4: JSON contract guard (criterion 6)

Files: `test/low-stock.test.ts`.

1. Add a test that `GET /api/products` returns the product for `LOW-A` with exactly the keys `id, code, name, priceCents, taxRate, stock, reorderLevel, weightGrams` (no `lowStock` or similar key).
   - Note: this test is a contract guard. It is expected to pass before and after the change, because the JSON is not touched; it fails only if a later edit adds a field. It is not a red-green test.
   - Command: `bash scripts/test.sh`. Expected: passes.

## Task 5: full verification (criterion 7)

1. Run `bash scripts/test.sh`. Expected: passes for the whole suite, including the existing catalogue, invoice and other tests.
2. Run `npm run build`. Expected: passes.

## Commit messages

- Task 1: `Add the low-stock predicate with tests`
- Task 2: `Mark low-stock products on the products page`
- Task 3: `Count low-stock products on the overview`
- Task 4 and 5: `Test that the products JSON is unchanged`
