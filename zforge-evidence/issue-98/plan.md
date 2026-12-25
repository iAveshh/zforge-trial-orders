# Plan: save where an order came from (issue-98)

## Summary

Add `source` (`phone`, `email`, `web`; default `phone`) to orders: a migration, input reading, store, the API answers, the new-order form, the order page, and `docs/api.md`. Every code task starts with a failing test, runs the test command (`bash scripts/test.sh`), then the build command (`npm run build`). Each task leaves the tree green. Two explicit exceptions: Task 3 is a regression guard that passes with no change (written before the change so a later column change fails it), and Task 6 is documentation with no test (verified by reading).

Commands used by every task:
- Test: `bash scripts/test.sh` (expected: all tests pass, including the new ones of the task)
- Build: `npm run build` (expected: passes)
- Install, only if dependencies are missing: `bash scripts/install.sh`

Database: the tests read the database URL from the environment variable `ZFORGE_DB_URL` (set by the run). Never hard-code the value.

Scope note on the spec: `GET /api/orders/:id` does not exist on main (`src/orders/routes.ts` has `GET /api/orders` and `GET /api/orders.csv`, and `POST /api/orders` and `POST /api/orders/:id/lines`). The ticket does not ask for it, and the revision request asks that it not be built or tested. Acceptance criterion 5 of the approved spec still names it; the spec is not changed by this plan, so the mismatch is flagged for the approver. Criterion 5 is checked on the answers of `POST /api/orders`, `POST /api/orders/:id/lines` and `GET /api/orders`.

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

## Task 2: Order source through input, store and API answers

Acceptance criteria covered: 1, 2, 3, 5.

Files:
- Modify `test/orders.test.ts` (new tests, and `source` added to the key list of the test "keeps the API list as it was")
- Modify `test/orders-csv.test.ts` (`source` added to the key list of the test "has one row per order, newest first, with the totals"; the CSV file itself stays as it is)
- Modify `test/emails.test.ts` (`source: 'phone'` added to the complete `ORDER` object)
- Modify `test/sort.test.ts` (`source: 'phone'` added to the complete object built by `order()`)- Modify `src/orders/input.ts` (exports `SOURCES`, `Source`, and the reader `readSource`)
- Modify `src/orders/store.ts` (`OrderSummary` gains `source`; `SUMMARY` selects `o.source`; `createOrder` takes `source: Source = 'phone'`)
- Modify `src/orders/routes.ts` (the API route passes `order.source` from `readNewOrder` into `createOrder`)
- Modify `src/seed.ts` only if it breaks (it should not, because the parameter has a default)

Note: `ListedOrder` in `src/orders/sort.ts` extends `OrderSummary`, so it gets `source` by itself; no change to `sort.ts` is needed.

Steps:
1. Write the failing tests in `test/orders.test.ts` style: `POST /api/orders` without `source` creates an order with `source` `phone`; with `source` `null` the same; with each of `phone`, `email`, `web` the order gets that value; with `''`, `Phone`, `fax`, the JSON number `1`, and the JSON boolean `true` each answers 400 `invalid_input` and no order is created (check the order count before and after). Extend the same tests: the answer of `POST /api/orders` carries `source`, the answer of `POST /api/orders/:id/lines` carries `source`, and `GET /api/orders` carries `source` for each order.
   Also update the existing tests now, so the suite is consistent before the code changes: add `source` to the key list of "keeps the API list as it was" in `test/orders.test.ts`; add `source` to the key list of "has one row per order, newest first, with the totals" in `test/orders-csv.test.ts` (the CSV file itself stays as it is); add `source: 'phone'` to the complete `ORDER` object in `test/emails.test.ts` and to the object built by `order()` in `test/sort.test.ts`.
2. Run `bash scripts/test.sh`. Expected: the new tests and the updated key-list tests fail.
3. In `src/orders/input.ts`, export `SOURCES = ['phone', 'email', 'web'] as const` and `type Source = (typeof SOURCES)[number]`. Add a `readSource` reader that accepts an absent field or `null` as `phone`, accepts exactly the three values, and refuses everything else as `invalid_input` (400) using the same error helper that `readText`/`readWhole` use in `src/http/input.ts`. Add `source: readSource(fields)` to `readNewOrder`, placed before the customer lookup so the error does not depend on the customer. Read `src/http/input.ts` first to reuse its helpers and refusal shape; do not change its behaviour. `input.ts` imports only `../http/input.js`, so `store.ts` may import `Source` from it with no cycle.
4. In `src/orders/store.ts`: add `source: Source` to `OrderSummary`; add `o.source` to the `SUMMARY` query. `getOrder` already reads `${SUMMARY}`, so it carries `source` with no further change. Change `createOrder` to `createOrder(pool, customerId, note, source: Source = 'phone')` and insert with `INSERT INTO orders (customer_id, note, source) SELECT id, $2, $3 FROM customers WHERE id = $1 RETURNING id`. The default keeps `src/seed.ts` and the calls in `test/order-line-prices.test.ts` compiling unchanged.
5. In `src/orders/routes.ts`: pass `order.source` through from `readNewOrder` into `createOrder` in the API route.
6. Run `bash scripts/test.sh`. Expected: all tests pass.
7. Run `npm run build`. Expected: passes (the type check covers the tests too).

Commit message: `Store, check and return the order source`

## Task 3: CSV stays unchanged (regression guard, documented exception)

Acceptance criteria covered: non-goal (CSV columns unchanged).

Files:
- Modify `test/orders-csv.test.ts` (add a guard assertion)

Steps:
1. Add a guard test: the first line of `GET /api/orders.csv` equals the header string already asserted in `test/orders-csv.test.ts` (reuse that expected header literal; do not add a column). Exception to test-first: this test is expected to pass with no source change, because `src/orders/csv.ts` picks its columns explicitly. It is written before any change so that a later change to the columns would fail it.
2. Run `bash scripts/test.sh`. Expected: passes without any change in `src/orders/csv.ts`.
3. Run `npm run build`. Expected: passes.

Commit message: `Pin the order CSV columns`

## Task 4: New-order form has a source select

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

## Task 5: Order page shows the source to staff and to the customer

Acceptance criteria covered: 6.

Files:
- Modify `src/orders/pages.ts` (a labelled line `Source` in the order details)
- Modify `test/order-page-source.test.ts`

Steps:
1. Write failing tests: the order page of an order with source `web` shows `Source` and `web` for a staff session; the same page for the customer session of that order's customer shows it too; a customer session of another customer is still refused by the existing rules (no change to access).
2. Run `bash scripts/test.sh`. Expected: the new tests fail.
3. Add the labelled line in the order details in `src/orders/pages.ts` from `order.source`.
4. Run `bash scripts/test.sh`. Expected: all tests pass.
5. Run `npm run build`. Expected: passes.

Commit message: `Show the order source on the order page`

## Task 6: API documentation (documented exception: no test)

Acceptance criteria covered: the documentation standard and the spec's API-documentation design (no numbered criterion).

Files:
- Modify `docs/api.md` (the paragraph beginning "The calls below return the order", and the `POST /api/orders` row of the orders table)

Steps:
1. Docs have no test. Verify by reading the result.
2. In `docs/api.md`, add `source` to the paragraph beginning "The calls below return the order". In the `POST /api/orders` row, show the body `{ "customerId": 1, "note": "", "source": "phone" }`, mark `source` as optional, state the default `phone`, and state that any other value answers 400 `invalid_input`.
3. Run `bash scripts/test.sh`. Expected: all tests pass (no test changed by this task).
4. Run `npm run build`. Expected: passes.
5. Read `docs/api.md` back and confirm both places (the paragraph and the POST row) name `source`, the default `phone`, and the 400 rule. Expected: all four present.

Commit message: `Document the order source in the API`

## Task 7: Full check

Acceptance criteria covered: all 1 to 7.

Steps:
1. Run `bash scripts/test.sh`. Expected: all tests pass.
2. Run `npm run build`. Expected: passes.
3. Confirm each criterion 1 to 7 has a passing test named in the tasks above. Expected: every criterion is covered.

Commit message: none (verification only).

## Acceptance criteria map

- 1 (API accepts phone, email, web): Task 2 (API), Task 4 (form post)
- 2 (absent or null is phone): Task 2
- 3 (other values refused with 400 and no order): Task 2
- 4 (form select, refusal on post): Task 4
- 5 (API answers carry source: POST /api/orders, POST /api/orders/:id/lines, GET /api/orders): Task 2
- 6 (order page shows source for staff and customer): Task 5
- 7 (existing orders read phone): Task 1

## Notes

- Formatting is done by zforge; no formatting step is planned.
- No report, no change to prices, stock, invoices or returns, no change to the CSV columns.
- Tier: medium.
