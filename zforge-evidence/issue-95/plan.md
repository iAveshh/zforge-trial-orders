# Plan: show the number of orders per status on the order list (issue-95)

## Summary

The order list at `/orders` gets one line above the table with the count of orders in each status, in the form `N draft, N placed, N shipped, N cancelled`. The counts are taken in memory from the same `listOrders(pool, customerOf(account))` result the table is built from, before the rows are built and before `sortOrders`, so the counts are the same for every sort and are scoped to the viewer. No schema change, no new route, no new dependency.

Tier: medium. Tasks: 4.

## Acceptance criteria covered

- AC1 (line directly above the table, after the link paragraph): Task 2.
- AC2 (counts equal the viewer's orders per status, staff and customer): Task 3.
- AC3 (same line for `sort=customer`, `sort=date`, `sort=total`): Task 2 (page test) and Task 3.
- AC4 (zero counts shown; empty list shows all zeros): Task 1 (function) and Task 2 (page).
- AC5 (sum equals the number of visible orders, staff and customer): Task 3.
- AC6 (a customer's line counts only that customer's orders): Task 3.
- AC7 (new test file; existing tests still pass): Tasks 1 to 4.

## Files

- `src/orders/status.ts`: add `countByStatus`.
- `src/orders/pages.ts`: `ordersPage` takes the counts and renders the line.
- `src/orders/routes.ts`: the `GET /orders` handler computes the counts from the `listOrders` result and passes them to `ordersPage`.
- `test/orders-status-counts.test.ts`: new test file (created in Task 1).

No other file changes. Do not stage `zforge-evidence/**` or `zforge-work/**` in any commit.

## Task 1: `countByStatus` in the status module

Files: `src/orders/status.ts`, `test/orders-status-counts.test.ts`.

- [ ] Step 1: create `test/orders-status-counts.test.ts` with a `describe('countByStatus')` block. Import `countByStatus` from `../src/orders/status.js`. Build the input objects like `order()` in `test/sort.test.ts` (only `status` matters for the count; the other `OrderSummary` fields can be filled the same way). Tests:
  - two draft, one placed, zero shipped, one cancelled gives `{ draft: 2, placed: 1, shipped: 0, cancelled: 1 }`;
  - an empty array gives `{ draft: 0, placed: 0, shipped: 0, cancelled: 0 }` (all four keys present);
  - the returned object has exactly the keys of `STATUSES`, and the sum of its values equals the input length.
- [ ] Step 2: run `bash scripts/test.sh`. Expected: fails, because `countByStatus` is not exported from `src/orders/status.ts` (the type check or the new test reports it).
- [ ] Step 3: in `src/orders/status.ts`, add
  `export function countByStatus(orders: readonly Pick<OrderSummary, 'status'>[]): Record<Status, number>`
  with `import type { OrderSummary } from './store.js';` (type-only, so no runtime cycle). Start from `const counts = Object.fromEntries(STATUSES.map((status) => [status, 0])) as Record<Status, number>;`, then for each order do `counts[order.status] += 1`. Pure, no I/O. `STATUSES`, `canMove` and `MOVES` stay unchanged.
- [ ] Step 4: run `bash scripts/test.sh`. Expected: passes, including `test/status.test.ts` and `test/sort.test.ts`.
- [ ] Commit: `Count the orders of each status`. Stage only `src/orders/status.ts` and `test/orders-status-counts.test.ts`.

## Task 2: the line on the order list page, and its call site

Files: `src/orders/pages.ts`, `src/orders/routes.ts`, `test/orders-status-counts.test.ts`.

- [ ] Step 1: add a `describe` block with page tests. Use `startApp()` from `test/helpers/app.ts` (`app.get`, `app.post`, `app.stop`) and `newOrder` / `placedOrder` from `test/helpers/orders.ts`, in the same way as `test/customer-page.test.ts`. Tests:
  - the page has a `<p>` directly after the link paragraph and directly before `<div class="table">`, whose text is exactly `N draft, N placed, N shipped, N cancelled` (AC1), with the counts of the orders created in the test;
  - `/orders?sort=customer`, `/orders?sort=date` and `/orders?sort=total` return the same line (AC3);
  - a status with no orders shows `0` (for example `0 cancelled`), and an empty list shows `0 draft, 0 placed, 0 shipped, 0 cancelled` (AC4). For the empty case, use a fresh `startApp()` in its own `describe` or a test with no orders created before it, since the shared database may hold orders.
  Expected now: fails, because the page has no such line.
- [ ] Step 2: run `bash scripts/test.sh`. Expected: fails on the new page tests.
- [ ] Step 3: in `src/orders/pages.ts`:
  - change the signature to `ordersPage(orders: ListedOrder[], counts: Record<Status, number>, customerView = false): Html`, importing `STATUSES` and `type Status` from `./status.js`;
  - directly after the existing link `<p>...</p>` and before `<div class="table">`, add
    `<p>${STATUSES.map((status, index) => html\`${index > 0 ? ', ' : ''}${counts[status]} ${status}\`)}</p>`.
    The `html` template joins an array's items with `''` (see `render` in `src/web/html.ts`), so the `, ` separator is written inside each item, as shown; a plain `.join(', ')` on `Html` objects would print `[object Object]`. Each number and status goes through the template, so it is escaped. Do not change the table, the links or the header.
- [ ] Step 4: in `src/orders/routes.ts`, in the `GET /orders` handler: after `const orders = await listOrders(...)`, add `const counts = countByStatus(orders);` (import from `./status.js`), and call `ordersPage(sortOrders(rows, sort), counts, isCustomer(account))`. `counts` comes from `orders` before `rows` is built, so the sort cannot change it.
- [ ] Step 5: run `bash scripts/test.sh`. Expected: passes, including `test/customer-page.test.ts`, `test/orders-csv.test.ts`, `test/sort.test.ts`, `test/status.test.ts` and `test/access-customer.test.ts`.
- [ ] Commit: `Show the order counts per status above the order list`. Stage `src/orders/pages.ts`, `src/orders/routes.ts`, `test/orders-status-counts.test.ts`.

## Task 3: the counts are scoped to the viewer

Files: `test/orders-status-counts.test.ts`. Code changes only if a test fails.

- [ ] Step 1: add HTTP tests for the counts. Setup:
  - shipping needs stock: for each product that will be shipped, use `newProduct(app, ...)` and then `stockIn(app.db.pool, productId, 'Main', quantity)` from `test/helpers/orders.ts`, because `shipOrder` fails with `not_enough_stock` otherwise. Ship with `app.post('/api/orders/:id/ship', { carrier, trackingCode })` using `SHIPMENT` from `test/helpers/orders.ts`. Cancel with `app.post('/api/orders/:id/cancel')`. Place with `placedOrder`, or `app.post('/api/orders/:id/place')`.
  - create several customers with `app.post('/api/customers', ...)` and orders for each with `app.post('/api/orders', { customerId, note })`, as `ordersFor` does in `test/customer-page.test.ts`. `newOrder` creates a new customer on every call, so do not use it for the per-customer orders.
  - staff session (the default `startApp()` session): orders in each of the four statuses; the line equals the per-status counts of all orders, and the four numbers sum to the number of orders staff can see (AC2, AC5).
  - customer session: for two customers with orders in different statuses, sign in as each customer by creating an account with `createAccount(app.db.pool, email, await hashPassword(...), 'customer', customer.id)` and a session with `createSession(app.db.pool, accountId)`, then send the session as the `cookie: session=<token>` header (see `createCustomerSession`-style setup in `test/helpers/access.ts` around line 118 and `test/access-customer.test.ts` near line 121). Each customer's line matches only that customer's orders, and the sum equals that customer's visible orders (AC2, AC5, AC6).
  Expected: these pass with the Task 2 code. If one fails, change `src/orders/routes.ts` so the counts use the same `listOrders(pool, customerOf(account))` result as the table, then re-run.
- [ ] Step 2: run `bash scripts/test.sh`. Expected: passes.
- [ ] Commit: `Test the order counts for staff and for customers`. Stage `test/orders-status-counts.test.ts`, plus `src/orders/routes.ts` only if it changed.

## Task 4: whole suite and build

Files: none (verification only).

- [ ] Step 1: run `bash scripts/test.sh`. Expected: type check, all tests and the invoice service tests pass.
- [ ] Step 2: run `npm run build`. Expected: passes.
- [ ] No commit if nothing changed. If Step 1 or 2 fails, fix the cause in the file it names (for example a type error in `src/orders/status.ts` or `src/orders/pages.ts`), re-run both steps, and commit the fix as `Fix the order counts` with the files named.

## Risks and rollback

- A customer seeing other customers' counts: prevented by using the same scoped `listOrders` result; AC6 tests it in Task 3.
- Rollback: revert the commits of Tasks 1 to 3. No data or schema change.

## Notes for the build

- Test commands: only `bash scripts/test.sh` and `npm run build`. Do not run other project commands.
- The tests read the database address from the environment (the code reads `DATABASE_URL` or `ZFORGE_DB_URL`; the run's `ZFORGE_DB_*` variables are set for the tests). Do not hard-code any of these values.
- Formatting: zforge formats the change's files; no formatting step is listed here.
