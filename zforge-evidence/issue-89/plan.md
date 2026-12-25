# Plan: filter the order list by status (issue-89, #89)

Tier: medium. Spec: `zforge-evidence/issue-89/spec.md`. Tasks: 5.

Project commands used by this plan: `bash scripts/install.sh` (install), `bash scripts/test.sh` (type check, tests, invoice-service tests), `npm run build` (build). Local-service variables `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`, `ZFORGE_DB_URL` are read from the environment by the tests; nothing here starts services or hard-codes their values.

Formatting: zforge formats the change's files; no formatting step is planned.

## Design decisions

- The status helper lives in a new sibling module `src/orders/filter.ts` (the spec allows a sibling module), not in `sort.ts`, because it filters rather than sorts.
- `parseStatusFilter(query: URLSearchParams): Status | undefined` returns the value only when exactly one `status` value is present and it is one of `STATUSES`; otherwise `undefined` (a repeated or unknown value shows all orders).
- `filterByStatus<T extends { status: Status }>(rows: T[], status: Status | undefined): T[]` returns a new array; with `undefined` it returns a copy of all rows.
- `ordersPage` gains two parameters after `customerView`: `status: Status | undefined` and `sort: SortKey`. Its signature becomes `ordersPage(orders: ListedOrder[], customerView: boolean, status: Status | undefined, sort: SortKey): Html`. Its only caller is `GET /orders` in `src/orders/routes.ts`, updated in Task 4.
- Sort links are built as `/orders?sort=<key>` plus `&status=<status>` when a filter is active. The All link is always a link to `/orders`. Each status link is `/orders?status=<status>`, except the active status link, which is plain text (its label only). Status values are fixed strings from `STATUSES`, so no extra escaping beyond the `html` template.
- The status link row is shown to staff and customers alike; the "New order" link stays staff-only.
- The API routes (`GET /api/orders`, `GET /api/orders.csv`) are not touched.

## Task 1: status filter helper (tests first)

Files:
- Create `test/filter.test.ts`
- Create `src/orders/filter.ts`

Step 1, failing test. Write `test/filter.test.ts` with:
- `parseStatusFilter(new URLSearchParams('status=placed'))` is `'placed'`; same for `draft`, `shipped`, `cancelled`.
- `parseStatusFilter` is `undefined` for `''`, `'status='`, `'status=unknown'`, `'status=Placed'` (case differs), `'status=placed&status=draft'` (repeated), and for no `status` parameter at all.
- `filterByStatus` with `'placed'` keeps only the rows whose `status` is `placed`, in the same order; with `undefined` it returns every row; the input array is not changed (compare its ids before and after).
- Rows in the test are `{ id: number; status: Status }` objects.

Run: `bash scripts/test.sh`. Expected result: the new test file fails (module `../src/orders/filter.js` not found). This is the expected red step.

Step 2, implement `src/orders/filter.ts`:
- `import { STATUSES, type Status } from './status.js';`
- `export function parseStatusFilter(query: URLSearchParams): Status | undefined` as described above: `const values = query.getAll('status'); if (values.length !== 1) return undefined; return STATUSES.find((status) => status === values[0]);`
- `export function filterByStatus<T extends { status: Status }>(rows: T[], status: Status | undefined): T[]` returns `status === undefined ? [...rows] : rows.filter((row) => row.status === status)`.

Run: `bash scripts/test.sh`. Expected result: passes.

Commit message: `Add the status filter helper for the order list`.

Acceptance criteria covered: 1 (helper part), 3 and 4 (unknown and absent values give no filter).

## Task 2: the status link row and the sort links keep the filter (tests first)

Files:
- Create `test/orders-status-page.test.ts`
- Modify `src/orders/pages.ts`

Step 1, failing test. Write `test/orders-status-page.test.ts` over HTTP, following `test/customer-page.test.ts`: `startApp()` in `beforeAll`, `app.stop()` in `afterAll`, `app.get(...)` for the page, and `newProduct`/`placedOrder` from `test/helpers/orders.js` to create orders. Check the response text (`response.text`):
- Each of the five labels appears as a link: `href="/orders"` for All, `href="/orders?status=draft"`, `href="/orders?status=placed"`, `href="/orders?status=shipped"`, `href="/orders?status=cancelled"` for Draft, Placed, Shipped, Cancelled.
- On `GET /orders?status=placed`, the Placed label is plain text (no `href="/orders?status=placed"` anywhere in the body), and the other four status links are still present.
- On `GET /orders?status=placed&sort=total`, the Customer column link is `href="/orders?sort=customer&status=placed"`, the Created link is `href="/orders?sort=date&status=placed"` and the Total link is `href="/orders?sort=total&status=placed"`.
- On `GET /orders` (no filter), the sort links are unchanged from today: `href="/orders?sort=customer"`, `href="/orders?sort=date"`, `href="/orders?sort=total"`.
- For a customer account (set up as in `test/access-customer.test.ts`), `GET /orders` shows the status links and the body does not contain `New order`.

Note: the page-level checks that need the `ordersPage` change are in this task; the route-level filtering is in Task 3.

Run: `bash scripts/test.sh`. Expected result: the new tests fail, because `ordersPage` has no status links yet and its signature has no status or sort argument (a type error in the typecheck step is also an expected red result).

Step 2, implement in `src/orders/pages.ts`:
- Import `type Status, STATUSES` from `./status.js` and `type SortKey` from `./sort.js` (next to the existing `ListedOrder` import).
- Change the signature to `ordersPage(orders: ListedOrder[], customerView: boolean, status: Status | undefined, sort: SortKey): Html`.
- Add a helper `function listHref(sort: SortKey, status: Status | undefined): string` that returns `/orders?sort=${sort}` plus `&status=${status}` when `status` is set. Use it for the three column-header links. The Customer link uses `'customer'`, Created uses `'date'`, Total uses `'total'`, always with the active `status`.
- Add a labelled status row above the `<div class="table">`, after the existing `<p>` line: links for All (`/orders`), Draft, Placed, Shipped and Cancelled (`/orders?status=<status>`), built from `STATUSES` with the labels capitalised. The link whose status is active is written as plain text (its label only). When `status` is undefined, the All label is plain text.
- Keep the existing `New order` and `Download CSV` links as they are.
- Do not add the active sort marking (not requested).
- Update the one caller in `src/orders/routes.ts` (`GET /orders` handler) so the tree stays green: call `ordersPage(sortOrders(rows, sort), isCustomer(account), undefined, sort)`. Task 3 replaces the `undefined` with the parsed filter.

Run: `bash scripts/test.sh`. Expected result: passes; the new page tests pass and the existing tests are unchanged.

Commit message: `Show the status links on the order list and keep the filter in the sort links`.

Acceptance criteria covered: 2 and part of 5 (sort links keep the status).

## Task 3: filter the list in the GET /orders route (tests first)

Files:
- Create `test/orders-status-filter.test.ts`
- Modify `src/orders/routes.ts`

Step 1, failing test. Write `test/orders-status-filter.test.ts` using `startApp` from `test/helpers/app.ts` and `newProduct`/`placedOrder` from `test/helpers/orders.js`, with the customer account set up as in `test/access-customer.test.ts` (read it first and reuse its setup; do not invent new helpers). Seed one order each in `draft`, `placed`, `shipped` and `cancelled`, and one customer account with orders of two statuses. Check:
- `GET /orders?status=placed` contains the placed order's `#<id>` link and none of the other three orders' links (acceptance 1). Repeat for `draft`, `shipped` and `cancelled`.
- `GET /orders` with no `status` lists all four orders (acceptance 3). `GET /orders?status=unknown` and `GET /orders?status=placed&status=draft` list all four (acceptance 4).
- `GET /orders?status=placed&sort=total` lists only the placed order and the Customer link in the body contains `status=placed` (acceptance 5).
- A customer's `GET /orders?status=<status>` shows only that customer's orders with that status, and the body has no `New order` text (acceptance 6).

Run: `bash scripts/test.sh`. Expected result: the new tests fail, because the route ignores `status` and shows every order.

Step 2, implement in `src/orders/routes.ts`:
- Import `parseStatusFilter` and `filterByStatus` from `./filter.js`.
- In the `GET /orders` handler: `const sort = parseSort(query); const status = parseStatusFilter(query);` then load `orders` with `listOrders(pool, customerOf(account))` as today, then `const kept = filterByStatus(orders, status)`, then compute lines only for `kept` (`listLinesOf(pool, kept.map((order) => order.id))`), build `rows` from `kept`, and return `ordersPage(sortOrders(rows, sort), isCustomer(account), status, sort)`.
- The customer scope (`customerOf`) is applied by `listOrders` before the filter, so a customer only ever sees their own orders.
- The `GET /api/orders` and `GET /api/orders.csv` handlers are not changed.

Run: `bash scripts/test.sh`. Expected result: passes.

Commit message: `Filter the order list by status`.

Acceptance criteria covered: 1, 3, 4, 5, 6.

## Task 4: the API is unchanged (characterisation tests)

Files:
- Add to `test/orders-status-filter.test.ts` (the file created in Task 3; the existing tests are not touched).

Step 1. Add tests that `GET /api/orders` and `GET /api/orders.csv` return every order, with and without `?status=placed`, and that the two bodies are identical. This is a characterisation step, not a red step: the API never reads `status`, so these tests pass as soon as they are written. Run `bash scripts/test.sh`. Expected result: passes. If one fails, the cause is an API change made in Task 3, which must be reverted there.

Commit message: `Test that the order API ignores the status filter`.

Acceptance criteria covered: 7.

## Task 5: final check

- Run `bash scripts/test.sh`. Expected result: passes (type check, all tests, invoice-service tests).
- Run `npm run build`. Expected result: passes.
- Do not run any other project command.

Acceptance criteria covered: all, through the tests above; the build check is required by the workflow.

## Acceptance criteria map

1. `/orders?status=<status>` shows only that status: Task 1 (helper), Task 3 (route tests).
2. Labelled links All, Draft, Placed, Shipped, Cancelled: Task 2.
3. No `status` shows every order: Task 1 (helper), Task 3.
4. Unknown status shows every order: Task 1, Task 3.
5. Status and sort combine; sort links keep `status`: Task 2 (links), Task 3 (route test).
6. Customer sees only their own orders with that status; no "New order": Task 3.
7. API unchanged: Task 4.

## Risks

- A dropped filter on a sort link: covered by the Task 2 link tests and the Task 3 `sort=total` route test.
- The `ordersPage` signature change: its only caller is `src/orders/routes.ts`, updated in Task 2 so each commit stays green.
