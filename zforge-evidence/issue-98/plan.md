# Plan: save where an order came from (issue-98)

## Summary

Add `source` (`phone`, `email`, `web`; default `phone`) to orders: a migration, input reading, store, the API and CSV-safe summary, the new-order form, the order page, and `docs/api.md`. Every code task starts with a failing test (Task 4 is a regression guard, Task 7 is documentation with no test), runs the test command (`bash scripts/test.sh`), then the build command (`npm run build`). Each task leaves the tree green.

Commands used by every task:
- Test: `bash scripts/test.sh` (expected: all tests pass, including the new ones of the task)
- Build: `npm run build` (expected: passes)
- Install, only if dependencies are missing: `bash scripts/install.sh`

Database: the tests read the database URL from the environment variable set by the run (`ZFORGE_DB_URL`, and the host and port variables). Never hard-code the values.

## Task 1: Migration 017 adds `source` to orders

Acceptance criteria covered: 7 (existing orders read `phone`).

Files:
- Create `test/order-source-migration.test.ts`
- Create `db/migrations/017_order_source.sql`

Steps:
1. Write the failing test in the style of `test/order-warehouse-migration.test.ts`: copy migrations up to 016, migrate, insert one customer (name `Ada`, the same columns as `seedOrders` in that file) and one placed order (`INSERT INTO orders (customer_id, note, status, placed_at)`), copy up to 017, migrate, and expect the migrated list to be `['017_order_source.sql']` and the row's `source` to be `phone`. Also expect that an insert with `source` `'Phone'` is refused by the database (CHECK).
2. Run `bash scripts/test.sh`. Expected: the new test fails (no migration 017 yet).
3. Create `db/migrations/017_order_source.sql` with:
   `ALTER TABLE orders ADD COLUMN source text NOT NULL DEFAULT 'phone' CHECK (source IN ('phone', 'email', 'web'));`
4. Run `bash scripts/test.sh`. Expected: all tests pass.
5. Run `npm run build`. Expected: passes.

Commit message: `Add order source column (migration 017)`

## Task 2: Input reads `source` and refuses other values

Acceptance criteria covered: 1, 2, 3 (the API part of the rule).

Files:
- Modify `test/orders.test.ts` (new tests)
- Modify `src/orders/input.ts`

Steps:
1. Write failing API tests in `test/orders.test.ts` style: `POST /api/orders` without `source` creates an order with `source` `phone`; with `source` `null` the same; with each of `phone`, `email`, `web` the order gets that value; with `''`, `Phone`, `1`, `fax` each answers 400 `invalid_input` and no order is created (check the order count before and after).
2. Run `bash scripts/test.sh`. Expected: the new tests fail.
3. In `src/orders/input.ts`, add a `readSource` reader (in the same file, used by `readNewOrder`) that accepts an absent field or `null` as `phone`, accepts exactly `phone`, `email`, `web`, and refuses everything else as `invalid_input` (400) using the same error helper that `readText`/`readWhole` use in `src/http/input.ts`. Add `source: readSource(fields)` to `readNewOrder`, placed before the customer lookup so the error does not depend on the customer. Read `src/http/input.ts` first to reuse its helpers and refusal shape; do not change its behaviour.
4. Run `bash scripts/test.sh`. Expected: the input tests still fail only because the store does not save `source` yet (criteria 1 and 2 need Task 3). Refused-value tests (criterion 3) pass.
5. Run `npm run build`. Expected: passes.

Commit message: `Read and check the order source on input`

## Task 3: Store saves and returns `source`

Acceptance criteria covered: 1, 2, 5.

Files:
- Modify `src/orders/store.ts`
- Modify `src/orders/sort.ts` (the `ListedOrder` type gains `source`)
- Modify `src/orders/routes.ts` (the API route passes `source` to `createOrder`)
- Modify `test/orders.test.ts` (assertions on the returned `source`)

Steps:
1. Extend the failing tests from Task 2: the answer of `POST /api/orders`, `GET /api/orders` and `GET /api/orders/:id` each contain `source` with the value sent.
2. Run `bash scripts/test.sh`. Expected: the new assertions fail.
3. In `src/orders/store.ts`: add `source: Source` to `OrderSummary`; add `o.source` to the `SUMMARY` query. `getOrder` (the order detail, used by `GET /api/orders/:id` and by the order page) already reads `${SUMMARY}`, so it carries `source` with no further change; assert this in the test. Change `createOrder` to `createOrder(pool, customerId, note, source)` and insert it with `INSERT INTO orders (customer_id, note, source) SELECT id, $2, $3 FROM customers WHERE id = $1 RETURNING id`. The type is defined in `src/orders/input.ts` as `export const SOURCES = ['phone', 'email', 'web'] as const; export type Source = (typeof SOURCES)[number];`. `store.ts` imports `Source` from `./input.js`; this creates no cycle because `input.ts` imports only `../http/input.js`.
4. In `src/orders/sort.ts`: add `source` to `ListedOrder` so it matches `OrderSummary`.
5. In `src/orders/routes.ts`: pass `order.source` through from `readNewOrder` into `createOrder` in the API route.
6. Run `bash scripts/test.sh`. Expected: all tests pass.
7. Run `npm run build`. Expected: passes.

Commit message: `Store and return the order source`

## Task 4: CSV stays unchanged

Acceptance criteria covered: non-goal (CSV columns unchanged).

Files:
- Modify `test/orders-csv.test.ts` (add a guard assertion)

Steps:
1. Add a guard test: the first line of `GET /api/orders.csv` equals the header string already asserted in `test/orders-csv.test.ts` (read that file and reuse its expected header literal; do not add a column). This is a regression guard, so it is expected to pass with no source change; it is written before any change so that a later change to the columns would fail it.
2. Run `bash scripts/test.sh`. Expected: passes without any change in `src/orders/csv.ts`, because it picks its columns explicitly.
3. Run `npm run build`. Expected: passes.

Commit message: `Pin the order CSV columns`

## Task 5: New-order form has a source select

Acceptance criteria covered: 4.

Files:
- Create `test/order-page-source.test.ts` (new page tests for the form and the order page; the style follows `test/order-page-warehouse.test.ts`)
- Modify `src/orders/pages.ts` (select `name="source"` with options `phone`, `email`, `web`, `phone` selected)
- Modify `src/orders/routes.ts` (form route passes the field through)

Steps:
1. Write failing page tests: the new-order form contains `<select name="source">` with the three options and `phone` selected; a form post with `source=email` creates an order with `email`; a form post with `source=fax` answers the error page with `invalid_input` and creates no order.
2. Run `bash scripts/test.sh`. Expected: the new tests fail.
3. Add the select in `src/orders/pages.ts` next to the note field, and pass the form field through in `src/orders/routes.ts` to `readNewOrder` and `createOrder`.
4. Run `bash scripts/test.sh`. Expected: all tests pass.
5. Run `npm run build`. Expected: passes.

Commit message: `Add the order source to the new-order form`

## Task 6: Order page shows the source to staff and to the customer

Acceptance criteria covered: 6.

Files:
- Modify `src/orders/pages.ts` (a labelled line `Source` in the order details)
- Modify `test/order-page-source.test.ts` (or the page test chosen in Task 5)

Steps:
1. Write failing tests: the order page of an order with source `web` shows `Source` and `web` for a staff session; the same page for the customer session of that order's customer shows it too; a customer session of another customer is still refused by the existing rules (no change to access).
2. Run `bash scripts/test.sh`. Expected: the new tests fail.
3. Add the labelled line in the order details in `src/orders/pages.ts` from `order.source`.
4. Run `bash scripts/test.sh`. Expected: all tests pass.
5. Run `npm run build`. Expected: passes.

Commit message: `Show the order source on the order page`

## Task 7: API documentation

Acceptance criteria covered: the documentation standard and the spec's API-documentation design (no numbered criterion).

Files:
- Modify `docs/api.md` (the paragraph beginning "The calls below return the order", and the `POST /api/orders` row of the orders table)

Steps:
1. Docs have no test. Verify by reading the result.
2. In `docs/api.md`, add `source` to the paragraph beginning "The calls below return the order". In the `POST /api/orders` row, show the body `{ "customerId": 1, "note": "", "source": "phone" }`, mark `source` as optional, state the default `phone`, and state that any other value answers 400 `invalid_input`.
3. Run `bash scripts/test.sh`. Expected: all tests pass (no test changed by this task; the run confirms nothing else broke).
4. Run `npm run build`. Expected: passes.
5. Read `docs/api.md` back and confirm both places (the paragraph and the POST row) name `source`, the default `phone`, and the 400 rule. Expected: all four present.

Commit message: `Document the order source in the API`

## Task 8: Full check

Acceptance criteria covered: all 1 to 7.

Steps:
1. Run `bash scripts/test.sh`. Expected: all tests pass.
2. Run `npm run build`. Expected: passes.
3. Confirm each criterion 1 to 7 has a passing test named in the tasks above. Expected: every criterion is covered.

Commit message: none (verification only).

## Acceptance criteria map

- 1 (API accepts phone, email, web): Tasks 2, 3
- 2 (absent or null is phone): Task 2
- 3 (other values refused with 400 and no order): Task 2
- 4 (form select, refusal on post): Task 5
- 5 (API carries source): Task 3
- 6 (order page shows source for staff and customer): Task 6
- 7 (existing orders read phone): Task 1

## Notes

- Formatting is done by zforge; no formatting step is planned.
- No report, no change to prices, stock, invoices or returns, no change to the CSV columns.
- Tier: medium.
