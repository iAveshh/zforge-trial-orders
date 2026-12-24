# Plan: Sort orders by date, customer or total (issue-10, #10)

Spec: `zforge-evidence/issue-10/spec.md` (approved). Tier: medium.
Commands from `zforge.yaml`: install `bash scripts/install.sh`, test `bash scripts/test.sh`, build `npm run build`.

Environment note: `scripts/install.sh` runs `npm ci` and then `pip install -r requirements-dev.txt` from PyPI. The run's network note refuses `pypi.org` and `files.pythonhosted.org`. If the pip step fails for that reason, the invoice-service tests cannot run here. That is a limit of this environment, not a defect of the change. Do not work around it.

Test database: `src/db/url.ts` reads `DATABASE_URL`, or `ZFORGE_DB_URL` when `DATABASE_URL` is unset. The run prompt says the tests run with `ZFORGE_DB_URL` set (with `ZFORGE_DB_HOST` and `ZFORGE_DB_PORT` also set). Nothing in this plan starts a service or hard-codes an address or password.

Test scope, checked: `vitest.config.ts` includes `test/**/*.test.ts`, and `tsconfig.json` includes `src`, `test` and `vitest.config.ts`. So a new `test/sort.test.ts` is run by `npm test` and type-checked by `npm run typecheck`, and the red step is real. Nothing in this plan starts a service or hard-codes a database address or password.

Each code task (Tasks 1, 3, 4, 5) starts with a failing test. The exceptions are Task 0 (install), Task 2 (the query plumbing, see its note) and Task 6 (build and final check), which have no failing test of their own. Each code task: write it, run the test command, see it fail for the stated reason, implement, run again, see it pass. Each task leaves the tree green when it is committed.

Verification: `scripts/test.sh` runs `npm run typecheck` and `npm test` first and then the invoice-service pytest. Read the printed output of the whole run. If the run stops at the Python step because pip is refused, report that, give the typecheck and Node test results as printed, and do not claim the invoice-service tests passed.

## Task 0: Install

- Run `bash scripts/install.sh`. Expected: `npm ci` succeeds. The pip step is subject to the environment note above.

## Task 1: Sort keys and the sort function (pure)

Files:
- create `src/orders/sort.ts`
- create `test/sort.test.ts` (vitest, no database)

Failing test first:
- `parseSort(new URLSearchParams(''))` returns `'date'`.
- `parseSort(new URLSearchParams('sort='))` returns `'date'`.
- `parseSort(new URLSearchParams('sort=unknown'))` returns `'date'`.
- `parseSort(new URLSearchParams('sort=total&sort=customer'))` returns `'date'` (repeated parameter).
- `parseSort` returns `'customer'`, `'total'`, `'date'` for `sort=customer`, `sort=total`, `sort=date`.
- `sortOrders` by `customer`: names `b`, `A`, `a2`, `C` give `A`, `a2`, `b`, `C` (compare the lowercased names with `<` and `>`, code-point order); ties by `createdAt` descending, then `id` descending.
- `sortOrders` by `total`: highest `totalCents` first; ties by `createdAt` descending, then `id` descending.
- `sortOrders` by `date`: `createdAt` descending, then `id` descending.
- `sortOrders` does not mutate its input.

Run `bash scripts/test.sh`. Expected before the change: the run fails first at the type check, because `test/sort.test.ts` imports `src/orders/sort.ts`, which does not exist yet (the type check runs before the tests). Either that type error or the import error is the expected red result.

Implementation (`src/orders/sort.ts`):
- `export type SortKey = 'date' | 'customer' | 'total';`
- `export interface ListedOrder extends OrderSummary { totals: Totals }`, with `import type` from `./store.js` and `../pricing/price.js`.
- `export function parseSort(query: URLSearchParams): SortKey`: read `query.getAll('sort')`; return the value only when exactly one value is present and it is one of the three keys; otherwise `'date'`.
- `export function sortOrders(orders: ListedOrder[], key: SortKey): ListedOrder[]`: a sorted copy, by the rules in the tests above.

Maps to criteria 2, 3, 4, 5, 6, 9.

Run `bash scripts/test.sh` again. Expected: pass.

Commit message: `Add the order sort keys and the sort function`

## Task 2: The query string reaches the handler

Files:
- `src/http/router.ts`: add `query: URLSearchParams` to `Context`, with the doc comment "The query string of the request; empty when there is none."
- `src/app.ts`: at line 63, pass `query: new URL(request.url ?? '/', 'http://localhost').searchParams` in the context object, next to `fields`. This keeps every parameter after the first `?`. The path split at line 53 stays as it is.
- Checked by grep of `src/` and `test/` for `Context` and `handle(`: `Context` is built only at `src/app.ts:63`, and no test builds one.

Test: this is the stated exception to the test-first rule. A request to `/orders?sort=total` already returns 200 today, because the query is stripped and ignored, so there is no failing test to write for this task alone. The failing tests for the behaviour are in Tasks 1 and 5. This task is verified by the type check and by the existing suite passing unchanged.

Run `bash scripts/test.sh`. Expected: pass.

Maps to: the input for criteria 2 to 6.

Commit message: `Pass the query string to route handlers`

## Task 3: Load the lines of all listed orders in one query

Files:
- `src/orders/store.ts`: add `export async function listLinesOf(db: Queryable, orderIds: number[]): Promise<Map<number, PricedLine[]>>`. It runs one query: `SELECT l.order_id AS "orderId", l.quantity, l.unit_price_cents AS "unitPriceCents", l.tax_rate AS "taxRate" FROM order_lines l WHERE l.order_id = ANY($1::int[])`, then groups the rows by `orderId`. An order with no lines gets no entry. An empty `orderIds` returns an empty map without a query. `PricedLine` is imported as a type from `../pricing/price.js`.
- `src/orders/routes.ts`: the `GET /orders` route becomes: `const query = parseSort(context.query)`; `const orders = await listOrders(pool)`; `const lines = await listLinesOf(pool, orders.map((o) => o.id))`; `const rows = orders.map((o) => ({ ...o, totals: orderTotals(lines.get(o.id) ?? []) }))`; `return { page: ordersPage(sortOrders(rows, query)) }`. Import `parseSort` and `sortOrders` from `./sort.js`.

Failing test first (`test/orders.test.ts`, in the `describe('orders')` block): `listLinesOf` is not exported yet, so the test fails: the import is missing, and the type check fails on it too. The exact runtime error depends on how vitest loads the module; the expected result is a failing test, not a pass. The test imports `listLinesOf` from `../src/orders/store.js`, creates a product and two orders through the API (one with two lines, one with none), calls `listLinesOf(app.db.pool, [withLines.id, noLines.id])`, and expects a map with exactly one key, the id of the order that has lines, whose value is its two lines (quantity, unit price and tax rate matching the products). The order with no lines has no key. It also calls `listLinesOf(app.db.pool, [])` and expects an empty map.

Run `bash scripts/test.sh`. Expected: pass after the change.

Maps to: criterion 1 (the list and the order page both call `orderTotals` on the same lines), and the spec's mitigation of one query for all lines.

Commit message: `Load the lines of the listed orders in one query`

## Task 4: The Total column and sort links on the page

Files:
- `src/orders/pages.ts`:
  - `ordersPage(orders: ListedOrder[]): Html`, with `ListedOrder` imported from `./sort.js`. The page does not mark the active sort column in this change.
  - Headers: `<th><a href="/orders?sort=date">Created</a></th>`, `<th><a href="/orders?sort=customer">Customer</a></th>`, `<th class="number"><a href="/orders?sort=total">Total</a></th>`. The Order, Status and Delivery headers are unchanged.
  - Cell: after the Delivery cell, `<td class="number">${formatCents(order.totals.totalCents)}</td>`. `formatCents` is already imported.
- `src/orders/routes.ts`: already calls `ordersPage(sortOrders(rows, query))` from Task 3.

Failing test first (`test/orders.test.ts`): `GET /orders` text contains `href="/orders?sort=date"`, `href="/orders?sort=customer"`, `href="/orders?sort=total"`, and `<th class="number"><a href="/orders?sort=total">Total</a></th>`. Expected before the change: fails, because the links and the column do not exist.

Run `bash scripts/test.sh`. Expected: pass after the change.

Maps to: criteria 1 (the column) and 7.

Commit message: `Show the total and sort links on the order list`

## Task 5: Integration tests for the list and the API

Files: `test/orders.test.ts` only.

Failing tests first, in a new `describe('order list sorting')` block. Setup uses `app.post` directly, not the `newOrder` helper, because `newOrder` always creates the same customer:
- Customers with distinct names: `app.post('/api/customers', { ...CUSTOMER, name })`, with `CUSTOMER` imported from `./helpers/fixtures.js` (its fields: `name`, `email`, `addressLine1`, `addressLine2`, `city`, `postcode`, `country`). Use three names that differ in case and order, for example `beta`, `Alpha`, `gamma`.
- Orders: `app.post('/api/orders', { customerId, note: '' })`, then lines via `app.post('/api/orders/<id>/lines', { productId, quantity })`. Products come from `newProduct(app, { priceCents, taxRate, stock })` with different prices and tax rates, so the totals differ. Totals follow `orderTotals`: net plus 750 shipping, plus tax per line, rounded half up.
- `GET /orders?sort=customer`: the `class="name"` cells appear in the order `Alpha`, `beta`, `gamma`.
- `GET /orders?sort=total`: the rows appear highest total first.
- `GET /orders?sort=date` and `GET /orders` with no `sort`: newest first; the first rows are the most recently created orders, matching `GET /api/orders` order.
- `GET /orders?sort=`, `GET /orders?sort=unknown` and `GET /orders?sort=total&sort=customer`: status 200, newest first.
- Total column: for each listed order, the row's total cell equals the `Total` on `GET /orders/<id>` (matched with the same regex form as the existing tests, `<dt>Total</dt>\s*<dd>...</dd>`), formatted with two decimals.
- API unchanged: `GET /api/orders` returns orders whose keys are exactly `customerId, customerName, status, deliveryDate, note, createdAt, placedAt, id` (the columns that `listOrders` returns; no `invoiceId`, `lines`, `shipment` or `totals`), and the ids are newest first. Assert the sorted key list equals the expected list.

Run `bash scripts/test.sh`. Expected: pass after Tasks 1 to 4.

Maps to: criteria 1, 2, 3, 4, 5, 6, 8, 9.

Commit message: `Test the order list sorting and the API shape`

## Task 6: Build and final check

- Run `npm run build`. Expected: passes.
- Run `bash scripts/test.sh` again. Expected: passes (subject to the environment note on pip).
- Confirm the diff touches only `src/http/router.ts`, `src/app.ts`, `src/orders/sort.ts`, `src/orders/store.ts`, `src/orders/routes.ts`, `src/orders/pages.ts`, `test/sort.test.ts`, `test/orders.test.ts`. `zforge-evidence/issue-10/network.json` is already modified in the working tree before this run; it is not part of the change and is not committed.

Commit message: none (verify only).

## Acceptance criteria map

| Criterion | Tasks |
|---|---|
| 1 Total column equals the order page total | 3, 4, 5 |
| 2 `sort=customer` | 1, 2, 5 |
| 3 `sort=total` | 1, 2, 5 |
| 4 `sort=date` | 1, 2, 5 |
| 5 no `sort`: newest first | 1, 3, 5 |
| 6 empty or unknown `sort`: 200, newest first | 1, 5 |
| 7 header links | 4, 5 |
| 8 API unchanged | 5 |
| 9 same sort value: newest first tie-break | 1, 5 |

## Out of scope (from the spec)

No sorting in the API, no paging, no reverse order, no change to `orderTotals`, no migration, no sorting of the order page or invoice list. The owner's PR comment confirms the total is shown for cancelled orders too, and the active sort column is not marked.
