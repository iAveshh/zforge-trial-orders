# Plan: Warehouses web page (issue-44, PR 72)

Tier: medium. Spec: `zforge-evidence/issue-44/spec.md` (approved). Five tasks, each leaves the tree green.

Commands: the test step is `bash scripts/test.sh`, which runs `npm run typecheck`, then `vitest run` over `test/`, then the invoice-service pytest; every "exit 0" below depends on all three. A single test file cannot be run on its own, because no other project command is allowed; a red step therefore shows the whole suite's result, and the expected failure is named in each task. The build step is `npm run build`.

Local-service variables: the tests read `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT` and `ZFORGE_DB_URL` from the environment. Nothing here starts a service or hard-codes a value.

Files touched: `src/warehouses/store.ts`, `src/warehouses/pages.ts` (new), `src/warehouses/routes.ts`, `src/web/layout.ts`, `test/warehouses-page.test.ts` (new), `test/stock-report.test.ts` (one assertion). No schema, no migration, no `docs/` or README change, no change to `/api/warehouses` or `/api/transfers`.

## Acceptance criteria map

| AC | Task |
|----|------|
| 1, 2, 3, 4 (overview list, add form, name_taken, invalid_input) | Task 2 |
| 5, 6 (warehouse page products, 404 ids) | Task 3 |
| 7 (move form and its notes) | Task 3 |
| 8, 9 (transfer redirect, refusals) | Task 4 |
| 10 (nav link on every page) | Task 2 (overview, products, stock report, error) and Task 3 (warehouse page) |
| 11 (GET changes no rows) | Task 3 |
| 12 (names shown as text) | Task 2 (warehouse names on the list) and Task 3 (warehouse and product names) |
| 13 (API unchanged, test, typecheck, build pass) | Task 1 to Task 5 (suite stays green each time); Task 5 runs the final checks |

## Task 1: store reads for one warehouse and its products

Files: `src/warehouses/store.ts`, `test/warehouses-page.test.ts` (new).

1. Failing test first. In `test/warehouses-page.test.ts`, with `startApp()` from `test/helpers/app.ts`, a `describe('warehouse store reads')`:
   - `getWarehouse(app.db.pool, mainId)` returns `{ id, name: 'Main', city }` of the seed row (`mainId` from `SELECT id FROM warehouses WHERE lower(name) = 'main'`).
   - `getWarehouse(app.db.pool, 999999)` rejects with an `AppError` whose `status` is 404, `code` is `not_found` and `message` is `Warehouse not found`.
   - `listWarehouseProducts(app.db.pool, mainId)` returns rows `{ id, code, name, quantity }` ordered by code. It includes a product with a `product_stock` row of quantity 0 and excludes a product that has a row only in another warehouse.
   - Run `bash scripts/test.sh`. Expected: fails at the type check, because `getWarehouse` and `listWarehouseProducts` are not exported from `src/warehouses/store.ts`.
2. Implement in `src/warehouses/store.ts`:
   - `import { conflict, notFound } from '../http/errors.js';` (the file already imports `conflict` from that module).
   - `export async function getWarehouse(pool: pg.Pool, id: number): Promise<Warehouse>`: `SELECT id, name, city FROM warehouses WHERE id = $1`; with no row, `throw notFound('Warehouse')`.
   - `export interface WarehouseProduct { id: number; code: string; name: string; quantity: number }`.
   - `export async function listWarehouseProducts(pool: pg.Pool, id: number): Promise<WarehouseProduct[]>`: `SELECT p.id, p.code, p.name, ps.quantity FROM product_stock ps JOIN products p ON p.id = ps.product_id WHERE ps.warehouse_id = $1 ORDER BY p.code`, with `[id]`.
3. Run `bash scripts/test.sh`. Expected: exit 0, all tests pass.
4. Commit: `Warehouse page: read one warehouse and its products (issue-44)`.

## Task 2: the overview page `/warehouses` and its add form

Files: `src/warehouses/pages.ts` (new), `src/warehouses/routes.ts`, `src/web/layout.ts`, `test/stock-report.test.ts`, `test/warehouses-page.test.ts`.

1. Failing tests in `test/warehouses-page.test.ts`, `describe('warehouses overview')`:
   - `GET /warehouses` answers 200, contains `<h1>Warehouses</h1>`, and its body rows are the warehouses ordered by id, starting with the seed `Main`. Table headers are `Name`, `City`.
   - `app.form('/warehouses', { name: 'North', city: 'Eastford' })` answers 303 with location `/warehouses`; the next `GET` lists `North`; the row count rises by one.
   - `app.form('/warehouses', { name: 'main', city: 'Town' })` answers 409 and the page contains `A warehouse with this name already exists`; the `warehouses` row count does not change.
   - `app.form('/warehouses', { name: '   ', city: 'Town' })` answers 400 with `Name is required`; `app.form('/warehouses', { name: 'Dock', city: ' ' })` answers 400 with `City is required`; neither adds a row.
   - A name `<i>W</i>` is shown escaped (`&lt;i&gt;W&lt;/i&gt;`) and not as markup.
   - Expected red result: `GET /warehouses` answers 404, so the overview tests fail.
   - In `test/stock-report.test.ts`, the nav assertion in `describe('stock report page')`, test `links to the report from the navigation after the Products link on every page (AC7)`: the regex is `/<a href="\/products">Products<\/a>\s*<a href="\/reports\/stock">Stock report<\/a>/`. Change it to `/<a href="\/products">Products<\/a>\s*<a href="\/warehouses">Warehouses<\/a>\s*<a href="\/reports\/stock">Stock report<\/a>/`. This is required because the new link sits between the two. Expected: the test passes only after step 3.
   - Add to `test/warehouses-page.test.ts` a nav test: the overview, `/products`, `/reports/stock` and `/no-such-page` each contain `<a href="/warehouses">Warehouses</a>` directly after the Products link (the same regex as above).
2. Implement:
   - `src/web/layout.ts`: add `<a href="/warehouses">Warehouses</a>` on the line after `<a href="/products">Products</a>`.
   - `src/warehouses/pages.ts`: `export function warehousesPage(warehouses: Warehouse[]): Html`, built with `layout('Warehouses', ...)`. The table has `<thead>` with `<th>Name</th><th>City</th>` and `<tbody>` with one `<tr>` per warehouse. Each name is `<a href="/warehouses/${w.id}">${w.name}</a>` inside `<td class="name">`, and the city is `<td>${w.city}</td>`. Below, `<h2>Add a warehouse</h2>` and `<form class="fields" method="post" action="/warehouses">` with `<label>Name <input name="name" required maxlength="100" /></label>`, `<label>City <input name="city" required maxlength="100" /></label>` and `<button>Add a warehouse</button>`. The file imports `html` and `Html` from `../web/html.js`, `layout` from `../web/layout.js`, and `Warehouse` from `./store.js`.
   - `src/warehouses/routes.ts`: add to `warehouseRoutes`:
     - `{ method: 'GET', path: '/warehouses', handle: async ({ pool }) => ({ page: warehousesPage(await listWarehouses(pool)) }) }`
     - `{ method: 'POST', path: '/warehouses', handle: async ({ pool, fields }) => { await addWarehouse(pool, readWarehouse(fields)); return { redirect: '/warehouses' }; } }`
     The file imports `warehousesPage` from `./pages.js`.
3. Run `bash scripts/test.sh`. Expected: exit 0, all tests pass, including the updated stock report nav test.
4. Commit: `Warehouses page: list and add form (issue-44)`.

## Task 3: the warehouse page `/warehouses/:id`

Files: `src/warehouses/pages.ts`, `src/warehouses/routes.ts`, `test/warehouses-page.test.ts`.

1. Failing tests in `test/warehouses-page.test.ts`, `describe('warehouse page')`. Create a product with `app.post('/api/products', {...})` and set stock with `app.post('/api/products/:id/stock', { warehouseId, quantity })`, as `test/stock-report.test.ts` does.
   - `GET /warehouses/:main` answers 200, `<h1>Main</h1>` and `<title>Main - Order desk</title>`. Its table headers are `Code`, `Name`, `Quantity`, and it lists exactly the products with a row in Main (quantity 0 shown as 0), with no product that has no row there.
   - An empty new warehouse shows its headers and no body rows.
   - When every product in the warehouse is at 0, and when the warehouse has no product, the page contains the note `No product can be moved from this warehouse`, and no `<select` and no `<form` with action `/warehouses/<id>/transfers`.
   - When the warehouse has a product above 0 but no other warehouse exists (use a fresh `startApp()`, where `Main` is the only warehouse, and add a product with stock in `Main`), the page contains `There is no other warehouse to move pieces to.`, and no `<select`.
   - Precedence: the first note wins. A warehouse with no product above 0 and no other warehouse (a new `startApp()` with only `Main`, no products in it) shows `No product can be moved from this warehouse`, not the second note.
   - When the form is shown: one `<select name="productId">` whose options are only the products above 0, one `<select name="toWarehouseId">` listing the other warehouses (not this one), `<input name="quantity" type="number" min="1" max="1000000" required />`, and the form action `/warehouses/<id>/transfers`.
   - `GET /warehouses/999999` answers 404 and the page contains `Warehouse not found`. `GET /warehouses/0`, `GET /warehouses/abc` and `GET /warehouses/01` answer 404 (the router does not match them).
   - A warehouse named `<i>W</i>` and a product named `<b>Bold</b>` appear escaped on its page (`&lt;i&gt;W&lt;/i&gt;`, `&lt;b&gt;Bold&lt;/b&gt;`), and not as markup.
   - The nav link `<a href="/warehouses">Warehouses</a>` directly after the Products link is present on this page.
   - Snapshot: the rows of `products`, `warehouses` and `product_stock` (ordered by id, `product_id`, `warehouse_id`) are equal before and after a `GET /warehouses` and a `GET /warehouses/:id` (AC 11).
   - Expected red result: `GET /warehouses/:id` answers 404, so these tests fail.
2. Implement:
   - `src/warehouses/pages.ts`: `export function warehousePage(warehouse: Warehouse, products: WarehouseProduct[], others: Warehouse[]): Html`, built with `layout(warehouse.name, ...)`. The `<h1>` and `<title>` take the warehouse name through the `html` template, which escapes it.
     - Table: `<th>Code</th><th>Name</th><th class="number">Quantity</th>`; one `<tr>` per product with `<td>${p.code}</td><td class="name">${p.name}</td><td class="number">${p.quantity}</td>`.
     - Move section, after the table. `const movable = products.filter((p) => p.quantity > 0)`. If `movable` is empty, a `<p>` with `No product can be moved from this warehouse: none has a quantity above 0.` If `others` is empty (checked after `movable`), a `<p>` with `There is no other warehouse to move pieces to.`. Otherwise `<h2>Move pieces</h2>` and `<form class="fields" method="post" action="/warehouses/${warehouse.id}/transfers">` with:
       - `<label>Product <select name="productId" required>` and one `<option value="${p.id}">${p.code} ${p.name}</option>` per movable product.
       - `<label>To warehouse <select name="toWarehouseId" required>` and one `<option value="${o.id}">${o.name}</option>` per other warehouse.
       - `<label>Quantity <input name="quantity" type="number" min="1" max="1000000" required /></label>`.
       - `<button>Move pieces</button>`.
   - `src/warehouses/routes.ts`: add `{ method: 'GET', path: '/warehouses/:id', handle: async ({ pool, id }) => { const warehouse = await getWarehouse(pool, id); const products = await listWarehouseProducts(pool, id); const others = (await listWarehouses(pool)).filter((w) => w.id !== id); return { page: warehousePage(warehouse, products, others) }; } }`. Import `getWarehouse`, `listWarehouseProducts` from `./store.js`, and `warehousePage` from `./pages.js`.
3. Run `bash scripts/test.sh`. Expected: exit 0, all tests pass.
4. Commit: `Warehouse page: products and move form (issue-44)`.

## Task 4: the move form posts to `/warehouses/:id/transfers`

Files: `src/warehouses/pages.ts`, `src/warehouses/routes.ts`, `test/warehouses-page.test.ts`.

1. Failing tests in `test/warehouses-page.test.ts`, `describe('warehouse transfer form')`. Product with 30 in Main and 5 in North, as in `test/transfers.test.ts` `setUp`:
   - `app.form('/warehouses/<main>/transfers', { productId: '<p>', toWarehouseId: '<north>', quantity: '10' })` answers 303, location `/warehouses/<main>`. Counts are Main 20 and North 15, same as `POST /api/transfers` in `test/transfers.test.ts`.
   - A posted `fromWarehouseId` of North is ignored: the form posted to `/warehouses/<main>/transfers` with `fromWarehouseId: '<north>'` still takes from Main (Main 20 after moving 10).
   - Quantity 31 from Main: 409, page contains `Not enough stock of`, counts unchanged.
   - Same warehouse (`toWarehouseId` = Main): 400, page contains `From and to must be different warehouses`, counts unchanged.
   - Destination over 1000000 (North at 999995, move 10): 400, page contains `Destination warehouse would hold more than 1000000 pieces`, counts unchanged.
   - `toWarehouseId` of 999999: 404, page contains `Warehouse not found`, counts unchanged (the existence check in step 2 answers it before the store runs).
   - `quantity` `abc`: 400, page contains `quantity must be a whole number`, counts unchanged.
   - `app.form('/warehouses/999999/transfers', { productId: '<p>', toWarehouseId: '<north>', quantity: '1' })` (a valid body, so `readTransfer` passes): 404 with `Warehouse not found`, counts unchanged.
   - Expected red result: the route answers 404, so the transfer tests fail.
2. Implement:
   - `src/warehouses/pages.ts`: `export function fromTransferForm(warehouseId: number, fields: Fields): Fields` returns `{ ...fields, productId: formWhole(fields.productId), toWarehouseId: formWhole(fields.toWarehouseId), quantity: formWhole(fields.quantity), fromWarehouseId: warehouseId }`. The `fromWarehouseId` key comes last, so a posted value cannot override the path's id. `formWhole` is from `../http/input.js`, `Fields` too.
   - `src/warehouses/routes.ts`: add `{ method: 'POST', path: '/warehouses/:id/transfers', handle: async ({ pool, id, fields }) => { const transfer = readTransfer(fromTransferForm(id, fields)); await getWarehouse(pool, transfer.fromWarehouseId); await getWarehouse(pool, transfer.toWarehouseId); await transferStock(pool, transfer); return { redirect: `/warehouses/${id}` }; } }`.
     - Imports: `readTransfer` from `../transfers/input.js`, `transferStock` from `../transfers/store.js`, `fromTransferForm` from `./pages.js`.
     - Order: `readTransfer` runs first (400 for bad fields and for the same warehouse), then the two `getWarehouse` existence checks (404 `Warehouse not found`), then `transferStock`, which does the locking and the rules (409, 400 destination cap, unknown product 404).
     - The `toWarehouseId` of 999999 case: `getWarehouse` answers 404 `Warehouse not found`, before the store runs. The store's `names no warehouse` message is then only reachable in a race, and the page shows it unchanged if it occurs.
3. Run `bash scripts/test.sh`. Expected: exit 0, all tests pass, and the `POST /api/transfers` tests in `test/transfers.test.ts` unchanged and passing.
4. Commit: `Warehouse page: move pieces between warehouses (issue-44)`.

## Task 5: final checks

Files: none changed.

1. Run `bash scripts/test.sh`. Expected: exit 0, typecheck clean, all tests pass.
2. Run `npm run build`. Expected: exit 0 (`tsc -p tsconfig.build.json`).
3. Check that `git status` lists only the files named in the header of this plan, and that `docs/` and `README.md` are unchanged.
4. No commit; the build stage handles the final commit if it made changes.

## Risks noted in the plan

- A posted `fromWarehouseId` must not move stock out of another warehouse: Task 4 test 2 covers it.
- A race with the API transfer: the page calls `transferStock` unchanged, so the existing row locks apply (spec, Risks).
- The `name_taken` path: `addWarehouse` raises `conflict`, which the existing `failure` path renders on the error page with status 409 (Task 2 test).
