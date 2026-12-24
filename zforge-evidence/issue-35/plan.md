# Plan: customer prices on an order (issue-35)

Tier: medium. Spec: `zforge-evidence/issue-35/spec.md` (the revised spec of 2026-12-24T18:18:36Z).
Tasks: 6. Test command: `bash scripts/test.sh`. Build command: `npm run build`.
Database: the tests read the connection from the environment (`ZFORGE_DB_URL`, `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`); no service is started by these tasks and no value is hard-coded.

Every task leaves the tree green. Tasks 1 to 4 are test-first; a task whose new test already passes against the current code says so and is a regression guard.

## Task 1: Acceptance criteria 2, 3, 7, 8: non-list, no-list, missing product, not draft

Files:
- Create `test/order-line-prices.test.ts`.
- Read `test/helpers/database.ts`, `test/helpers/fixtures.ts`, `test/helpers/orders.ts`, `test/price-lists-store.test.ts` for the helper and assertion style.
- Import the store functions from their modules: `setPrice`, `addPriceList` from `src/price-lists/store.ts`; `addCustomer`, `setCustomerPriceList` from `src/customers/store.ts`; `addProduct` from `src/products/store.ts`; `addLine`, `getOrder` from `src/orders/store.ts`.

Steps:
1. Write the test file. Use `createTestDatabase()` in `beforeAll` and `db.drop()` in `afterAll`. Create a product (`WIDGET`, normal `price_cents` 500), a customer with no price list, and a draft order.
2. Tests:
   - A customer with no list (`priceListId` null): `addLine` stores `unitPriceCents` 500 (criterion 3).
   - A customer whose list does not contain the product: `addLine` stores 500 (criterion 2).
   - A missing product id: `addLine` rejects with `not_found` and `listLines` for the order is unchanged (criterion 7, part 1).
   - An order that is placed (not draft): `addLine` rejects with `not_draft` and no line is saved (criterion 8).
3. Command: `bash scripts/test.sh`.
   Expected result: these four tests pass against the current code, because the current insert already reads `products.price_cents`. They guard the behaviour that must not change.

Commit message: `Test line prices for customers without a list, a missing product and a placed order`

## Task 2: Acceptance criteria 1, 7 (second part): list price on a new line

Files:
- Modify `test/order-line-prices.test.ts`.
- Modify `src/orders/store.ts` (function `addLine`).

Steps:
1. Add tests: a customer whose list has the product at 420 cents; `addLine` stores `unitPriceCents` 420 (criterion 1). Add a test that the product on the list yields exactly one line (criterion 7, part 2), with the order's line count checked after the call.
1a. Add one API test in `test/orders.test.ts` (the file already posts to `/api/orders/:id/lines` with the `app.post` helper from `test/helpers/app.ts`, see its existing lines test around line 32): the customer has the list price, `POST /api/orders/:id/lines` with `{ productId, quantity }`, and the answer's new line has `unitPriceCents` 420 (criterion 1 at the API).
2. Command: `bash scripts/test.sh`.
   Expected result: the new list-price test FAILS (the line stores 500); the other tests from Task 1 pass.
3. Implement in `src/orders/store.ts`. Replace the insert in `addLine` with one statement that reads the order's customer and that customer's list through a left join, so a product not on the list gives one row with the product price:
   ```sql
   INSERT INTO order_lines (order_id, product_id, quantity, unit_price_cents, tax_rate)
   SELECT $1, p.id, $3, COALESCE(lp.price_cents, p.price_cents), p.tax_rate
   FROM orders o
   JOIN customers c ON c.id = o.customer_id
   JOIN products p ON p.id = $2
   LEFT JOIN price_list_prices lp ON lp.price_list_id = c.price_list_id AND lp.product_id = p.id
   WHERE o.id = $1
   ```
   The names are verified against `db/migrations`: `price_list_prices(price_list_id, product_id, price_cents)` with `PRIMARY KEY (price_list_id, product_id)` (so the left join gives at most one row per product), `customers.price_list_id`, and `orders.customer_id`.
   The `lockOrder` call before the insert stays as it is (the order row is locked in the same transaction).
   Keep the `rowCount === 0` check for a missing product.
4. Command: `bash scripts/test.sh`.
   Expected result: all tests from Tasks 1 and 2 pass.

Commit message: `Price a new order line from the customer's price list when the product is on it`

## Task 3: Acceptance criteria 4, 5: existing lines keep their price

Files:
- Modify `test/order-line-prices.test.ts`.

Steps:
1. Add tests:
   - Add a line at the list price (420). Then `setPrice` on the list to 470, and separately remove the customer's list with `setCustomerPriceList(..., null)`. The line's `unitPriceCents` stays 420 and the order total computed from it stays the same (criterion 4).
   - Add a line at the normal price (500). Then change the product's `price_cents`. The line stays 500 (criterion 5).
2. Command: `bash scripts/test.sh`.
   Expected result: these pass against the Task 2 code, because the stored value is written once at insert. They are regression guards.

Commit message: `Test that lines keep their price when a price list or a product price changes`

## Task 4: Acceptance criterion 6: one statement under a concurrent list change

Files:
- Modify `test/order-line-prices.test.ts`.

Steps:
1. Use a second connection from `db.pool` (`pool.connect()`). On it: `BEGIN`, `UPDATE price_list_prices SET price_cents = 480` for the product on the list, and keep the transaction open. Do not commit yet.
2. While it is open, call `addLine` for the order. Expected: the stored `unitPriceCents` is the committed old value 420, and `addLine` does not wait on the second connection, because the change holds no lock that the insert needs (the insert reads only committed rows and locks only the order row).
3. On the second connection: `COMMIT` and release it. Call `addLine` again. Expected: the next line stores 480.
4. Use `try`/`finally` so the second connection is released even when an assertion fails.
5. Give this test an explicit vitest timeout of 5000 ms (third argument of `it`), so a blocked insert fails instead of hanging.
6. Command: `bash scripts/test.sh`.
   Expected result: the test passes against the Task 2 code. If it fails on the timeout, the statement is waiting on the list row, which the spec rules out; report it as a failure and do not change the design.

Commit message: `Test that a line price is the committed list price while a list change is open`

## Task 5: Acceptance criterion 9: documentation

Files:
- Modify `docs/api.md`: the `POST /api/orders/:id/lines` row (line 91) gets one sentence after the table or in the lines section: the unit price of a new line is the price of the product on the order customer's price list when the product is on it, else the product's normal price; the tax rate always comes from the product; later changes to a list or a product price do not change existing lines.
- Modify `README.md` line 47: replace "A line copies the price and tax rate of its product at the time it is added." with: "A line takes its price from the customer's price list when the product is on it, else from the product, at the time it is added; the tax rate still comes from the product."

Steps:
1. Edit both files. Do not change any other text.
2. Command: `bash scripts/test.sh`.
   Expected result: all tests pass. `test/orders-csv.test.ts` already reads `README.md` or `docs/api.md`; if it fails on the changed sentence, report it and fix the sentence, not the test.

Commit message: `Document the price of a new order line in the API docs and README`

## Task 6: Acceptance criterion 10: full check

Steps:
1. Command: `bash scripts/test.sh`. Expected result: all tests pass, including `test/order-line-prices.test.ts`.
2. Command: `npm run build`. Expected result: passes.
3. Do not start services. Do not run any other project command.

Commit message: none (verification only; the build stage commits the changes of Tasks 1 to 5).

## Acceptance criteria map

| Criterion | Task |
| --- | --- |
| 1 list price on a new line | 2 |
| 2 product not on the list | 1 |
| 3 no price list | 1 |
| 4 list change or removed list does not change an existing line | 3 |
| 5 product price change does not change an existing line | 3 |
| 6 one statement after the order row is locked, concurrent list change | 4 (code in 2) |
| 7 missing product refused, product on list gives one line | 1, 2 |
| 8 order not draft refused | 1 |
| 9 docs/api.md and README.md | 5 |
| 10 tests and build pass | 6 |

## Notes for review

- The zero-cent list price is allowed by issue-34 and the spec does not add a guard (spec risks). No task changes it.
- `src/seed.ts` calls `addLine` and gets the same rule without a change.
- No dependency, schema or migration change.
