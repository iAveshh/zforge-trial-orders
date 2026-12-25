# Plan: filter the order list by status (issue-89, #89)

Tier: medium. Spec: `zforge-evidence/issue-89/spec.md`. Tasks: 5. Revised after `/zforge revise` (feedback from iAveshh, 2026-12-25T08:43:03Z).

Project commands used by this plan: `bash scripts/install.sh` (install), `bash scripts/test.sh` (type check, tests, invoice-service tests), `npm run build` (build). Local-service variables `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`, `ZFORGE_DB_URL` are read from the environment by the tests; nothing here starts services or hard-codes their values.

Formatting: zforge formats the change's files; no formatting step is planned.

## Design decisions

- The status helper lives in a new sibling module `src/orders/filter.ts` (the spec allows a sibling module), not in `sort.ts`, because it filters rather than sorts.
- `parseStatusFilter(query: URLSearchParams): Status | undefined` returns the value only when exactly one `status` value is present and it is one of `STATUSES`; otherwise `undefined` (a repeated or unknown value shows all orders).
- `filterByStatus<T extends { status: Status }>(rows: T[], status: Status | undefined): T[]` returns a new array; with `undefined` it returns a copy of all rows.
- `ordersPage` gains two parameters after `customerView`: `status: Status | undefined` and `sort: SortKey`. Its signature becomes `ordersPage(orders: ListedOrder[], customerView: boolean, status: Status | undefined, sort: SortKey): Html`. Its only caller is `GET /orders` in `src/orders/routes.ts`. From Task 2 on, the route passes `parseStatusFilter(query)` as `status`; Task 3 only adds the filtering of the rows.
- Status link row (above the table, shown to staff and customers alike; the "New order" link stays staff-only):
  - With no filter, "All" is plain text and the four status labels are links `/orders?status=<status>`.
  - With a filter, "All" is a link `/orders`, the four status labels are links except the active one, which is plain text (its label only).
- Sort links are built by a helper `listHref(sort, status)`: `/orders?sort=<key>`, plus `&status=<status>` when a filter is active. The helper returns a string that is interpolated as a template value, so the `html` template escapes its `&` to `&amp;` in the page (the browser reads it as `&`). The plan does not work around this escaping.
- The API routes (`GET /api/orders`, `GET /api/orders.csv`) are not touched. The CSV export keeps its current behaviour (the spec's open question is answered: no change).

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
- Modify `src/orders/routes.ts` (the `GET /orders` caller only)

Step 1, failing test. Write `test/orders-status-page.test.ts` over HTTP, following `test/customer-page.test.ts`: `startApp()` in `beforeAll`, `app.stop()` in `afterAll`, `app.get(...)` for the page, and `newProduct`/`placedOrder` from `test/helpers/orders.ts` to create orders. Check the response text (`response.text`). Note that the navigation already has `<a href="/orders">Orders</a>` on every page, so a check for `href="/orders"` alone always passes; the All link is checked by its full text `<a href="/orders">All</a>`.
- On `GET /orders` (no filter): `All` is plain text, so `<a href="/orders">All</a>` is absent; each of Draft, Placed, Shipped and Cancelled is a link: `<a href="/orders?status=draft">Draft</a>`, `<a href="/orders?status=placed">Placed</a>`, `<a href="/orders?status=shipped">Shipped</a>`, `<a href="/orders?status=cancelled">Cancelled</a>`.
- On `GET /orders?status=placed`: `<a href="/orders">All</a>` is present; `Placed` is plain text (no `href="/orders?status=placed"` anywhere in the body); the Draft, Shipped and Cancelled links are still present.
- On `GET /orders?status=placed&sort=total`, the escaped sort links are `href="/orders?sort=customer&amp;status=placed"` (Customer), `href="/orders?sort=date&amp;status=placed"` (Created) and `href="/orders?sort=total&amp;status=placed"` (Total).
- On `GET /orders` (no filter), the sort links are unchanged from today: `href="/orders?sort=customer"`, `href="/orders?sort=date"`, `href="/orders?sort=total"`.
- For a customer account (set up as in `test/access-customer.test.ts`, helpers in `test/helpers/access.ts`), `GET /orders` shows the status links and the body does not contain `New order`.

Run: `bash scripts/test.sh`. Expected result: the new tests fail, because `ordersPage` has no status links yet and its signature has no status or sort argument (a type error in the typecheck step is also an expected red result).

Step 2, implement in `src/orders/pages.ts`:
- Import `type Status, STATUSES` from `./status.js` and `type SortKey` from `./sort.js` (next to the existing `ListedOrder` import).
- Change the signature to `ordersPage(orders: ListedOrder[], customerView: boolean, status: Status | undefined, sort: SortKey): Html`.
- Add a helper `function listHref(sort: SortKey, status: Status | undefined): string` that returns `/orders?sort=${sort}` plus `&status=${status}` when `status` is set. Use it for the three column-header links (Customer uses `'customer'`, Created uses `'date'`, Total uses `'total'`), always with the active `status`. Interpolate the result as a template value, so the escaping gives `&amp;`.
- Add the status row above the `<div class="table">`, after the existing `<p>` line. Its links are built from `STATUSES` with the labels capitalised. The All link is `/orders` and is plain text when `status` is undefined, a link when it is set. A status link is plain text when it is the active status, otherwise a link `/orders?status=<status>`.
- Keep the existing `New order` and `Download CSV` links as they are.
- Do not add the active sort marking (not requested).

Step 3, update the one caller in `src/orders/routes.ts` (`GET /orders` handler) to pass the parsed filter already in this task, so the page tests can pass: `const status = parseStatusFilter(query);` (import from `./filter.js`) and `return { page: ordersPage(sortOrders(rows, sort), isCustomer(account), status, sort) };`. The route does not yet filter the rows; that is Task 3.

Run: `bash scripts/test.sh`. Expected result: passes; the new page tests pass and the existing tests are unchanged.

Commit message: `Show the status links on the order list and keep the filter in the sort links`.

Acceptance criteria covered: 2 and part of 5 (sort links keep the status).

## Task 3: filter the list in the GET /orders route (tests first)

Files:
- Create `test/orders-status-filter.test.ts`
- Modify `src/orders/routes.ts`

Step 1, failing test. Write `test/orders-status-filter.test.ts` using `startApp` from `test/helpers/app.ts` and `newProduct`/`placedOrder` from `test/helpers/orders.ts`, with the customer account set up as in `test/access-customer.test.ts` (read it first and reuse its setup; do not invent new helpers). Seed one order each in `draft`, `placed`, `shipped` and `cancelled`, and one customer account with orders of two statuses. Check:
- Each order's row is identified by its link `href="/orders/<id>"` (not `#<id>`, which would also match `#10` for id 1). `GET /orders?status=placed` contains the placed order's `href="/orders/<id>"` and none of the other three orders' links (acceptance 1). Repeat for `draft`, `shipped` and `cancelled`.
- `GET /orders` with no `status` lists all four orders (acceptance 3). `GET /orders?status=unknown` and `GET /orders?status=placed&status=draft` list all four (acceptance 4).
- `GET /orders?status=placed&sort=total`: seed two placed orders whose totals differ, the higher one created first, so the expected order is the higher total first. The body lists only the placed orders, in total order (the higher-total order's row appears before the other's), and the Customer link is `href="/orders?sort=customer&amp;status=placed"` (acceptance 5).
- Customer fixture: create the customer account exactly as `test/access-customer.test.ts` does, using the helpers it imports from `test/helpers/access.ts`. Seed two orders for that customer, one `placed` and one `shipped`, plus one `placed` order for another customer. `GET /orders?status=placed` as that customer shows only its own placed order (not the other customer's, not its shipped one) and the body has no `New order` text (acceptance 6).

Run: `bash scripts/test.sh`. Expected result: the new tests fail, because the route does not yet filter the rows and shows every order.

Step 2, implement in `src/orders/routes.ts`:
- Import `filterByStatus` from `./filter.js` (`parseStatusFilter` is already imported from Task 2).
- In the `GET /orders` handler: `const sort = parseSort(query); const status = parseStatusFilter(query);` then load `orders` with `listOrders(pool, customerOf(account))` as today, then `const kept = filterByStatus(orders, status)`, then compute lines only for `kept` (`listLinesOf(pool, kept.map((order) => order.id))`), build `rows` from `kept`, and return `ordersPage(sortOrders(rows, sort), isCustomer(account), status, sort)`.
- The customer scope (`customerOf`) is applied by `listOrders` before the filter, so a customer only ever sees their own orders.
- The `GET /api/orders` and `GET /api/orders.csv` handlers are not changed.

Run: `bash scripts/test.sh`. Expected result: passes.

Commit message: `Filter the order list by status`.

Acceptance criteria covered: 1, 3, 4, 5, 6.

## Task 4: the API is unchanged (characterisation tests)

Files:
- Add to `test/orders-status-filter.test.ts` (the file created in Task 3; the existing tests are not touched).

Step 1. Add tests that `GET /api/orders` and `GET /api/orders.csv` return every order, with and without `?status=placed`, and that the two bodies are identical. This is a characterisation step and an explicit exception to the failing-test-first rule: the API never reads `status` and is out of scope, so the tests are written to pass against the unchanged API, and their job is to catch a regression made in Task 3. Run `bash scripts/test.sh`. Expected result: passes. If one fails, the cause is an API change made in Task 3, which must be reverted there.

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
- The escaped `&amp;` in the sort links: the tests check the escaped form the page sends; a browser reads it as `&`.
