# Plan: show the city in the order list (issue-88, #88)

Spec: `zforge-evidence/issue-88/spec.md` (approved). Tier: medium. Only the HTML `/orders` route, `ordersPage`, its row type and one new customer-city lookup change. The JSON API, the CSV, `SUMMARY`, `listOrders` and `OrderSummary` stay untouched.

Commands (from `zforge.yaml`): tests `bash scripts/test.sh`; build `npm run build`; install `bash scripts/install.sh` (workflow). Formatting: zforge formats the change's files; no formatting step here.

## Acceptance criteria map

- AC1 (City header after Customer): Task 1 (test), Task 2 (page).
- AC2 (cell shows the order's customer city): Task 1 (test), Task 2 (route and lookup).
- AC3 (admin, staff and customer views; customer sees own city only): Task 1 (test), Task 2 (route: lookup narrowed to the listed customer ids for every role).
- AC4 (escaping): Task 1 (test with `<` and `&` in the city), Task 2 (`html` template escapes `&`, `<`, `>`, `"`, `'`; checked in `src/web/html.ts`).
- AC5 (API and CSV unchanged): Task 3 (existing tests and a diff check).
- AC6 (sort links unchanged): Task 3 (existing `test/sort.test.ts` and `test/orders.test.ts` sort tests).
- AC7 (test and build pass): Task 3.

## Task 1: failing test for the City column (test first; committed with Task 2)

Files:
- Create `test/orders-list-city.test.ts`. Follow the setup of `test/orders.test.ts` (around line 287, `app.get('/orders')`) and the helpers in `test/helpers/app.ts`, `test/helpers/orders.ts` and `test/helpers/access.ts`.

Steps:
1. Write the test. Create a customer whose city is `Bergen <Nord> & Co`, and a second customer with city `Oslo`. Give each one order.
2. Assert `GET /orders` (admin) contains `<th>City</th>` placed after the `Customer` header.
3. Assert each row shows its customer's city: `Bergen &lt;Nord&gt; &amp; Co` in the row of its order, `Oslo` in the other. Assert the raw `<Nord>` markup is absent from the page.
4. Assert a customer account (use the customer session helper in `test/helpers/access.ts`) sees the `City` header and its own city, and does not see the other customer's city in its rows.
5. Assert a staff account sees the `City` header.
- Run `bash scripts/test.sh` now. Expected: the new test FAILS (no City column yet); the other tests pass. Do not commit yet.

## Task 2: render the City column and look up the cities (one commit)

Files:
- `src/orders/sort.ts`: add `export interface ListedOrderRow extends ListedOrder { customerCity: string; }`. Make `sortOrders` generic so the row type is kept: `export function sortOrders<T extends ListedOrder>(orders: T[], key: SortKey): T[]`. `compareBy` and `newestFirst` keep `ListedOrder`. `OrderSummary` is not changed.
- `src/orders/pages.ts`: `ordersPage(orders: ListedOrderRow[], customerView = false)`, with `ListedOrderRow` imported as a type from `./sort.js`. Add `<th>City</th>` after the Customer header, and `<td>${order.customerCity}</td>` after the customer name cell. The `html` template escapes the value.
- `src/customers/store.ts`: add `export async function citiesOf(pool: pg.Pool, ids: number[]): Promise<Map<number, string>>`. It returns an empty map without a query when `ids` is empty; otherwise `SELECT id, city FROM customers WHERE id = ANY($1::int[])`, with the ids de-duplicated first. Do not change `listCustomers`.
- `src/orders/routes.ts`, the `GET /orders` handler (lines 95 to 104): after `const orders = ...`, call `const cities = await citiesOf(pool, [...new Set(orders.map((order) => order.customerId))]);`. Give each row `customerCity: cities.get(order.customerId) ?? ''`, next to `totals`. Keep `sortOrders(rows, sort)` and `isCustomer(account)` as they are. Add `citiesOf` to the existing imports from `../customers/store.js`; `listCustomers` is still used by `/orders/new`.

Steps:
1. Make the changes above. Run `bash scripts/test.sh`. Expected: all tests pass, including the City test from Task 1. Run `npm run build`. Expected: passes (the row type and `ordersPage` change together, so the build compiles at this commit).
2. If a type error appears in `test/sort.test.ts`, fix it in `src/` only; `sortOrders` is generic, so its existing calls must compile without edits.
- Commit (test and implementation together): `Show the customer city column on the order list page`.

## Task 3: check that the API and CSV are unchanged; the final checks

Files: no source edits expected.

Steps:
1. Read the diff: `git diff main -- src/orders/store.ts src/orders/csv.ts src/customers/store.ts` must show no change to `listOrders`, `listOrderExport`, `SUMMARY` or `listCustomers` (only the added `citiesOf` in `src/customers/store.ts`). The diff of `src/orders/routes.ts` must touch only the `GET /orders` handler and the import.
2. Run `bash scripts/test.sh`. Expected: the existing API and CSV tests (`test/orders.test.ts`, `test/orders-csv.test.ts`) pass with unchanged expectations; the CSV header stays `order,customer,status,created,delivery,total`; the sort tests pass.
3. Run `npm run build`. Expected: passes.
- If a test fails, fix the cause in `src/`; do not edit the expectations of the API or CSV tests.
- Commit only if a fix was needed: `Fix the order list city change after checks`.

## Done means

- The City column appears after Customer for admin, staff and customer views, with escaped values; a customer sees only its own city.
- The API, the CSV and the sort links behave as before.
- `bash scripts/test.sh` and `npm run build` pass.
- Changed files: `src/orders/sort.ts`, `src/orders/pages.ts`, `src/orders/routes.ts`, `src/customers/store.ts` (added `citiesOf` only), and the new test file.
