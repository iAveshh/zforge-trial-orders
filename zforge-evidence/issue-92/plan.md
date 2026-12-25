# Plan: mark overdue orders in the order list (issue-92, #92)

Tier: medium. Spec: `zforge-evidence/issue-92/spec.md` (approved). Tasks: 3. Each task ends green, so each commit passes the tests.

Commands used by every task: test = `bash scripts/test.sh` (type check with `npm run typecheck`, which covers `src` and `test`, then the whole test suite, then the invoice service tests); build = `npm run build`. Run each one as its own command. The tests run with the `ZFORGE_DB_*` variables set by the run; nothing here starts a service.

Acceptance criteria map: AC1 to Task 1 (unit) and Task 2 (list page); AC2 to Task 1 (unit: equal date) and Task 2 (list page: future date); AC3 to Task 1 (unit: draft with past date) and Task 2 (list page: draft with past date); AC4 to Task 1 (unit: shipped) and Task 2 (list page: shipped); AC5 to Task 1 (unit: cancelled) and Task 2 (list page: cancelled); AC6 to Task 2 (staff and customer lists); AC7 to Task 2 (order page, customer-detail table and CSV contain no `Overdue`); AC8 to Task 3.

## Task 1: the overdue decision, with unit tests

Files:
- `src/orders/pages.ts`: add `export function isOverdue(order: Pick<OrderSummary, 'status' | 'deliveryDate'>, today: string): boolean`, returning `order.status === 'placed' && order.deliveryDate !== null && order.deliveryDate < today`. Doc comment: the comparison is a plain string comparison of `YYYY-MM-DD` values, correct because `src/db/pool.ts` maps DATE to text. Add `OrderSummary` to the type import from `./store.js` (the file already imports `Order` from there).
- Create `test/order-overdue.test.ts`, with unit tests that import `isOverdue` from `../src/orders/pages.js`:
  - `{ status: 'placed', deliveryDate: '2026-12-24' }`, today `'2026-12-25'`: overdue.
  - `{ status: 'placed', deliveryDate: '2026-12-25' }`, today `'2026-12-25'`: not overdue (equal to today).
  - `{ status: 'placed', deliveryDate: '2026-12-26' }`, today `'2026-12-25'`: not overdue.
  - `{ status: 'placed', deliveryDate: null }`: not overdue.
  - `{ status: 'draft', deliveryDate: '2020-01-01' }`: not overdue.
  - `{ status: 'shipped', deliveryDate: '2020-01-01' }`: not overdue.
  - `{ status: 'cancelled', deliveryDate: '2020-01-01' }`: not overdue.

Steps:
1. Write the test file first. Run the test command. Expected: fails in the typecheck with an error that `isOverdue` is not exported from `src/orders/pages.ts`, so the suite does not run. This is the red state.
2. Add `isOverdue` to `src/orders/pages.ts`.
3. Run the test command. Expected: passes.

Commit: `Decide when a placed order is overdue`

## Task 2: the mark in the order list, with HTTP tests

Files:
- `src/orders/pages.ts`: change the signature to `ordersPage(orders: ListedOrder[], today: string, customerView = false): Html`. In the Status cell replace `<td>${order.status}</td>` with `<td>${order.status}${isOverdue(order, today) && html` Overdue`}</td>`, so the text is `placed Overdue`. No other cell or the table layout changes.
- `src/orders/routes.ts`: line 102 becomes `ordersPage(sortOrders(rows, sort), new Date().toISOString().slice(0, 10), isCustomer(account))`. It is the only caller; no test calls `ordersPage` directly.
- `test/order-overdue.test.ts`: add HTTP tests with `startApp` from `./helpers/app.js` and the order helpers from `./helpers/orders.js` (the style of `test/order-page-warehouse.test.ts`). Set a past delivery date with an UPDATE of `orders.delivery_date` through `app.db.pool`, because a placed order gets today's date from `deliveryDate()`:
  - Placed order with delivery date `2000-01-01`: `GET /orders` shows `Overdue` in its row.
  - Placed order with delivery date `2999-12-31`: no `Overdue` in its row.
  - Draft order with delivery date `2000-01-01` set by UPDATE: no `Overdue` in its row.
  - Shipped order with delivery date `2000-01-01`: no `Overdue` in its row.
  - Cancelled order with delivery date `2000-01-01` (place, then cancel, so the date stays): no `Overdue` in its row.
  - Customer list (signed in as a customer, with the sign-in helper that `test/access-customer.test.ts` uses): the overdue placed order shows `Overdue`, and the customer and staff rows for it match.
  - AC7: `GET /orders/:id` for the overdue order, `GET /customers/:id` for its customer (the customer-detail orders table) and `GET /api/orders.csv` contain no `Overdue`.

Steps:
1. Add the HTTP tests. Run the test command. Expected: fails, because the list has no `Overdue` text yet (the new assertions fail; the Task 1 unit tests still pass).
2. Make the `pages.ts` and `routes.ts` edits above.
3. Run the test command. Expected: passes, including the existing order, CSV, sort and customer tests.
4. Run the build command. Expected: passes.

Commit: `Mark placed orders past their delivery date as Overdue in the order list`

## Task 3: final check against the spec

Files: none, unless Task 2 needs a fix; any fix is made test first.

Steps:
1. Run the test command. Expected: passes.
2. Run the build command. Expected: passes.
3. Check the diff against spec acceptance criteria 1 to 8. Each must map to a passing test or to the build. Any gap is fixed here.

Commit: none if nothing changed; otherwise `Close the gaps found when checking the overdue mark against the spec`

## Notes

- Formatting: zforge formats the change's files; no formatting step is listed.
- No schema change, no migration, no new route, no config change.
- The change touches `src/orders/pages.ts`, `src/orders/routes.ts` and `test/order-overdue.test.ts` only.
