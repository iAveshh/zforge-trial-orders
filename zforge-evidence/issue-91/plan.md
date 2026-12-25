# Plan: show the order list in pages of 50 (issue-91, #91)

Tier: medium. Spec: `zforge-evidence/issue-91/spec.md`. Tasks: 4.

Commands allowed by the run: `bash scripts/test.sh` (type check, then all tests), `npm run build`, and `bash scripts/install.sh`. Every task ends with `bash scripts/test.sh` green. The test script type-checks first, so a missing module or a changed signature fails at the type-check step (TS2307 or TS2554) before any test runs; that is the expected failure for the test-first steps.

Local-service variables (`ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`, `ZFORGE_DB_URL`) are read from the environment by the tests; nothing here starts a service or sets their values.

Formatting: zforge formats the change's files; no formatting step is listed.

Labels and placement (criterion 4): the links sit below the table, inside the same `<p>`-free block after `</div>` of the table, and their text is exactly `Next`, `Previous` and `First page`.

## Task 1: parse the page value

Files:
- Create `src/orders/paging.ts`
- Create `test/paging.test.ts`

Steps:
1. Write `test/paging.test.ts` first. It imports `parsePage`, `lastPage` and `pageOf` from `../src/orders/paging.js` and `PAGE_SIZE` too. It tests `parsePage(query: URLSearchParams): number | null`:
   - no `page` gives `1`;
   - `page=1`, `page=2`, `page=120` give `1`, `2`, `120`;
   - `page=0`, `page=-1`, `page=01`, `page=+2`, `page=2.0`, `page=1e2`, `page=abc`, `page=` and `page=2&page=3` give `null`;
   - `page=9007199254740993` (above the safe integer range) gives `null`.
   It also tests `lastPage(0)` is `1`, `lastPage(50)` is `1`, `lastPage(51)` is `2`, and `lastPage(120)` is `3`, and that `pageOf` of 120 rows on page 3 gives 20 rows.
2. Expected result before the implementation: `bash scripts/test.sh` stops at the type check with TS2307 (cannot find module `../src/orders/paging.js`).
3. Implement `src/orders/paging.ts`:
   - `export const PAGE_SIZE = 50;`
   - `parsePage`: `const values = query.getAll('page')`; if `values.length === 0` return `1`; if `values.length !== 1` return `null`; if the value matches `/^[1-9][0-9]*$/` and `Number.isSafeInteger(Number(value))` return `Number(value)`; otherwise return `null`.
   - `lastPage(count: number): number` returns `Math.max(1, Math.ceil(count / PAGE_SIZE))`.
   - `pageOf<T>(rows: T[], page: number): T[]` returns `rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)`.
4. Expected result: `bash scripts/test.sh` passes.

Commit message: `Parse the page of the order list`

## Task 2: render the page, its links and the empty pages

Files:
- Modify `src/orders/pages.ts`
- Create `test/orders-page-links.test.ts`

Steps:
1. Write `test/orders-page-links.test.ts` first. It calls `ordersPage(orders, customerView, paging)` with the full signature: `orders` is a `ListedOrder[]` (use the `order(...)` builder style of `test/sort.test.ts`), `customerView` is `false`, and `paging` is `{ page: number | null; lastPage: number; query: URLSearchParams }`. Cases:
   - page 2 of 3 with `query` `sort=total&page=2` has a Next link to `/orders?sort=total&page=3` and a Previous link to `/orders?sort=total`;
   - page 1 of 3 with `query` `` has a Next link to `/orders?page=2` and no Previous link;
   - page 3 of 3 has a Previous link and no Next link;
   - a single page (`lastPage` 1) has neither Next nor Previous;
   - page 4 of 3 (past the last page) has an empty table, a Previous link to page 3, and a `First page` link to `/orders`;
   - page `null` (an invalid page value) has an empty table, no Next and no Previous link, and a `First page` link to `/orders` keeping the other parameters;
   - page 1 with no orders (`lastPage` 1, empty rows) has an empty table and no `First page` link;
   - the header sort links (`/orders?sort=customer`, `/orders?sort=date`, `/orders?sort=total`) contain no `page`.
2. Expected result before the implementation: `bash scripts/test.sh` stops at the type check with TS2554 (expected 2 arguments, got 3) for `ordersPage`.
3. Change `ordersPage` in `src/orders/pages.ts` to `ordersPage(orders: ListedOrder[], customerView = false, paging?: Paging)`, where `Paging = { page: number | null; lastPage: number; query: URLSearchParams }` and `page: null` is a page value that is not valid. When `paging` is absent (the existing callers, if any), no paging links are rendered. Build each link query from a copy of `query`:
   - the page-1 rule: the `page` parameter is removed when the target page is 1, and set to the number otherwise; so Previous to page 1 is `/orders` plus the other parameters, and Next from page 1 is `page=2`;
   - Next to `page + 1` when `page !== null && page + 1 <= lastPage`;
   - Previous to `page - 1` when `page !== null && page - 1 >= 1 && page - 1 <= lastPage`;
   - `First page` to `/orders` (other parameters kept) when `page === null` or `page > lastPage`;
   - the table rows are shown only when `page !== null && page <= lastPage`; otherwise the table body is empty.
   The links are placed after the table's `</div>`, each as a plain `<a>` in a `<p>`, with the text `Next`, `Previous` or `First page`. The header sort links stay as they are.
4. Expected result: `bash scripts/test.sh` passes.

Commit message: `Show the page links of the order list`

## Task 3: page the /orders route, customers included

Files:
- Modify `src/orders/routes.ts`
- Create `test/orders-paging.test.ts`

Imports to add in `src/orders/routes.ts`: `lastPage`, `pageOf`, `parsePage` from `./paging.js`.

Steps:
1. Write `test/orders-paging.test.ts` first, with the app helper as in `test/orders.test.ts`. Fixtures: create 120 orders through `POST /api/orders` with one line each, created in order, with their totals varied so the total sort differs from the date sort (for example the quantity is `(index * 37) % 11 + 1` of one product). Cases (spec criteria 1 to 10):
   - `GET /orders` shows 50 rows, and page 2 (`/orders?page=2`) shows the orders 51 to 100 of the date list; page 3 shows the last 20 rows;
   - `GET /orders?sort=total&page=2` shows page 2 of the total sort, and its Next and Previous links contain `sort=total`;
   - page 4 and page 99 behave as in criterion 5; `page=0`, `page=abc`, `page=2.0` and a repeated `page` behave as in criterion 6;
   - a customer: create two customers, give 60 orders to customer A and 5 orders to customer B, and sign in as customer A (use the sign-in helper in `test/helpers/access.ts`). `GET /orders?page=2` shows 10 rows, all of customer A's orders, and no row of customer B (criterion 8). The customer's `/orders?page=2` has no `First page` link;
   - `GET /api/orders` and `GET /api/orders.csv` return all 120 orders (criterion 9);
   - the header sort links carry no `page` (criterion 10).
2. Expected result before the implementation: `bash scripts/test.sh` fails in the new file (page 2 shows all 120 rows, so the row-count assertion fails at runtime).
3. Change the `/orders` route in `src/orders/routes.ts`:
   - keep `parseSort(query)`, `listOrders`, `listLinesOf`, the totals and `sortOrders` as they are, and keep `customerOf` applied first (it is inside `listOrders`);
   - the page is read with `const page = parsePage(query)`;
   - `const sorted = sortOrders(rows, sort)`;
   - `const pages = lastPage(sorted.length)`;
   - the rows shown are `page === null ? [] : pageOf(sorted, page)`, so an invalid page shows an empty table and a page past the last page slices to nothing;
   - return `ordersPage(shown, isCustomer(account), { page, lastPage: pages, query })`.
   The customer filter is applied before the sort, as today, so a customer's pages count only that customer's orders. The API and CSV routes are not touched.
4. Expected result: `bash scripts/test.sh` passes; the existing `test/orders.test.ts`, `test/sort.test.ts`, `test/orders-csv.test.ts` and `test/access-*.test.ts` still pass.

Commit message: `Page the order list at 50 orders`

## Task 4: build and verify

Files: none changed.

Steps:
1. Run `npm run build`. Expected result: passes.
2. Run `bash scripts/test.sh`. Expected result: passes (type check, all tests, invoice service tests).

The build check is part of this task's verification because the workflow runs `npm run build` after the tests.

Commit message: none (no change; the task is a verification step).
