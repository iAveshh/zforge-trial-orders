# Plan: Stock report (issue-45, PR #67)

Tier: medium. Spec: `zforge-evidence/issue-45/spec.md` (approved scope; acceptance criteria AC1 to AC11 there).

Commands the plan uses (from `zforge.yaml`): test `bash scripts/test.sh`; build `npm run build`; install `bash scripts/install.sh`. No other project command is used. The database variables (`ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`, `ZFORGE_DB_URL`) are read from the environment by the test helpers; nothing here starts a service.

Tasks run in order. Each task leaves the tree green: the test file for a task is written in the same task as its implementation, and the test command passes at the end of each task.

## Task 1: Store module for the report data

Files:
- Create `src/reports/store.ts`.
- Create `test/stock-report.test.ts` (first part: store-level checks through the app helper is not needed; this task adds a unit check of the grouping/ordering function only).

Steps:
1. Write a failing test in `test/stock-report.test.ts`: a `describe('stock report rows')` block that imports `buildStockRows` from `../src/reports/store.js` and checks, with fixed in-memory input, that:
   - a product with no stock row for a warehouse gets quantity 0 in that column;
   - Total is the sum over warehouses;
   - a product whose Total is at or below a positive reorder level sorts before every unmarked product, and within each group the order is by `code`;
   - a product with reorder level 0 and Total 0 is not low.
   Expected result before implementation: the test file fails (module `src/reports/store.ts` missing). Command: `bash scripts/test.sh`.
2. Implement in `src/reports/store.ts`:
   - `export interface ReportRow { id: number; code: string; name: string; reorderLevel: number; quantities: number[]; total: number; low: boolean }` where `quantities` follows the warehouse order passed in.
   - `export function buildStockRows(warehouses: Warehouse[], flat: { productId: number; code: string; name: string; reorderLevel: number; warehouseId: number | null; quantity: number }[]): ReportRow[]` groups by product id. Each quantity is placed by matching `warehouseId` to the warehouse's `id` (not by array position); a warehouse with no entry for a product gets 0. Computes `total` as the sum of the quantities, sets `low` via `isLowStock({ stock: total, reorderLevel })` imported from `../products/store.js`. Sorts with a stable sort on the low flag only (`low` first), so the code order from the SQL is kept. This matches the products page, which uses the database's `ORDER BY code` collation.
   - `export async function stockReport(pool: pg.Pool): Promise<{ warehouses: Warehouse[]; rows: ReportRow[] }>`: calls `listWarehouses(pool)` (from `../warehouses/store.js`; it already returns rows `ORDER BY id`, so the column order is warehouse id order) and one `SELECT p.id AS "productId", p.code, p.name, p.reorder_level AS "reorderLevel", ps.warehouse_id AS "warehouseId", coalesce(ps.quantity, 0) AS quantity FROM products p LEFT JOIN product_stock ps ON ps.product_id = p.id ORDER BY p.code`, then `buildStockRows`.
   - A product with no stock rows arrives with a null `warehouseId` and contributes no quantity; all its warehouse cells are 0.
3. Run `bash scripts/test.sh`. Expected result: passes.
Commit: `Stock report: store for the report rows (issue-45)`.

## Task 2: Report route, page and navigation link

Files:
- Create `src/reports/routes.ts`.
- Modify `src/app.ts` (import `reportRoutes` and add `...reportRoutes` to the route list after `...warehouseRoutes`).
- Modify `src/web/layout.ts` (add `<a href="/reports/stock">Stock report</a>` after the Products link).
- Extend `test/stock-report.test.ts` with HTTP tests.

Steps:
1. Write failing HTTP tests using `startApp()` from `test/helpers/app.ts`, seeding through `POST /api/warehouses` (body `{name, city}`), `POST /api/products` (product fields as in `test/low-stock.test.ts`) and `POST /api/products/:id/stock` (body `{warehouseId, quantity}`):
   - AC1: `GET /reports/stock` answers 200, the `<h1>` is "Stock report", and there is one `<tr>` in the body per product.
   - AC2: header cells are Code, Name, one per warehouse in id order, then Total.
   - AC3: quantity per warehouse cell; 0 where no row; Total is the sum.
   - AC4/AC5/AC6: low products (reorder level > 0, Total at or below it) carry " Low stock" in their Name cell and come first, ordered by code within each group; reorder level 0 never marked; a product low in one warehouse but with Total above its reorder level is not marked; a product with Total at or below reorder level but no single warehouse low is marked.
   - AC7: the nav has `<a href="/reports/stock">Stock report</a>` after the Products link on `/`, `/products` and an error page (for example `GET /no-such-page`).
   - AC8: `GET /reports/stock` leaves `products`, `warehouses` and `product_stock` rows unchanged (compare `SELECT` results before and after via `app.db.pool.query`).
   - AC9: a product name `<b>Bold</b>` and warehouse name `<i>W</i>` appear escaped (`&lt;b&gt;`) and not as markup.
   - AC10: with no warehouses the header has Code, Name, Total only; with no products the table has headers and no `<tr>` in tbody.
   Expected before implementation: these tests fail (404 for `/reports/stock`, no nav link). Command: `bash scripts/test.sh`.
2. Implement `src/reports/routes.ts`:
   - `import type { Route } from '../http/router.js'` (as `src/products/routes.ts` does), and `reportRoutes: Route[]` with one `GET` route for `/reports/stock`: `handle: async ({ pool }) => ({ page: stockReportPage(await stockReport(pool)) })`.
   - `stockReportPage` uses `layout('Stock report', html\`...\`)` from `../web/layout.js` and `html` from `../web/html.js`, as `productsPage` does. Table: `<th>Code</th><th>Name</th>`, one `<th class="number">${warehouse.name}</th>` per warehouse, then `<th class="number">Total</th>`. Body rows: `<td>${code}</td><td class="name">${name}${low ? html\` Low stock\` : ''}</td>`, a `<td class="number">` per quantity, then the Total cell. All text passes through `html`.
3. Edit `src/web/layout.ts` nav and `src/app.ts` route list as above.
   The error page for AC7 is the one `failure()` in `src/app.ts` renders through `errorPage` (which uses `layout`) for an unknown path such as `GET /no-such-page`.
4. Run `bash scripts/test.sh`. Expected result: passes, including the existing low-stock and products tests.
Commit: `Stock report: page, route and navigation link (issue-45)`.

## Task 3: Build check and documentation check

Steps:
1. Run `npm run build`. Expected result: passes. First confirm by reading `tsconfig.build.json` that it includes `src/`, so the new `src/reports/` files are compiled; if it does not, the build step does not cover the change and this must be reported.
2. Run `bash scripts/test.sh` once more. Expected result: passes (type check, all vitest tests, invoice-service tests).
3. Confirm no file changes outside `src/reports/`, `src/app.ts`, `src/web/layout.ts` and `test/stock-report.test.ts`. The README and `docs/api.md` are not changed (the spec's Documentation section).
Commit: none needed if Tasks 1 and 2 are committed; otherwise commit `Stock report: build check (issue-45)` only if a fix was required.

## Coverage of acceptance criteria

| AC | Task |
|----|------|
| AC1 | Task 2 (route, h1, one row per product) |
| AC2 | Task 2 (headers) |
| AC3 | Task 1 (buildStockRows) and Task 2 (cells) |
| AC4 | Task 1 (sort) and Task 2 (HTTP order) |
| AC5 | Task 1 (reorder level 0) and Task 2 |
| AC6 | Task 1 (Total decides) and Task 2 |
| AC7 | Task 2 (layout link on three pages) |
| AC8 | Task 2 (read-only check) |
| AC9 | Task 2 (escaping) |
| AC10 | Task 2 (empty cases) |
| AC11 | Task 3 (test and build pass) |

## Notes
- No schema change, no migration, no change to `/api/products/:id/stock`, the products page or the overview.
- The Total is computed in TypeScript from one query, so the SQL does not depend on the number of warehouses.
- Formatting: zforge formats the change's files; this plan has no formatting step.
- Local-service variables: read by the test helpers from the environment only.
