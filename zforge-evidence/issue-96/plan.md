# Plan: save the discount code of an order (issue-96, PR 111)

Tier: medium. Spec: `zforge-evidence/issue-96/spec.md` (acceptance criteria 1 to 5).

Project commands used by this plan: `bash scripts/test.sh` (type check, the TypeScript tests, the invoice service tests) and `npm run build`. Both are the configured `stack.testCommand` and `stack.buildCommand`. The tests read the database address from the environment variables `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT` and `ZFORGE_DB_URL`; no task starts a service or writes those values.

Note on the spec: the spec on disk still names `GET /api/orders/:id` in its design and in the list of routes that return an order. That route does not exist on main (`src/orders/routes.ts`). This plan adds no route. The order is read through `GET /api/orders` and through the answers of `POST /api/orders`, `/lines`, `/place`, `/cancel` and `/ship`, which are the routes that exist.

## Acceptance criteria map

| Criterion | Tasks |
|---|---|
| 1. Form, `POST /orders` and `POST /api/orders` take an optional `discountCode` of at most 20 characters; longer is refused | 2, 3 |
| 2. The order in the API has `discountCode`, the stored code or `null` | 2 |
| 3. The order page shows the code when there is one | 4 |
| 4. Orders made before the change have `discountCode: null` in the API (including `GET /api/orders`) and show no code on the page | 1, 2 |
| 5. Changing the code changes no price, total or invoice | 2 |

## Task 1: the column (migration 017)

Files:
- Create `db/migrations/017_discount_code.sql` with exactly:
  `ALTER TABLE orders ADD COLUMN discount_code varchar(20);`
- Create `test/discount-code-migration.test.ts`, modelled on `test/account-roles-migration.test.ts`. It copies the migrations up to 016 into a folder under `zforge-work/` (the folder is removed afterwards), creates a customer and an order, then copies `017_discount_code.sql` and runs `migrate`.

Steps:
1. Write the migration test first. Expect `migrate` to return `['017_discount_code.sql']`, and the order created before the migration to read `discount_code` as `null`.
2. Run `bash scripts/test.sh`. Expected: the new test fails (the file does not exist yet, so the migration is not applied).
3. Create the migration file as above.
4. Run `bash scripts/test.sh`. Expected: passes.
5. Commit: `Add the discount_code column to orders (migration 017)`.

## Task 2: the field in the store and the API

Files:
- `src/orders/input.ts`: `readNewOrder` also returns `discountCode: readText(fields, 'discountCode', 'Discount code', { max: 20, optional: true })`.
- `src/orders/store.ts`:
  - `OrderSummary` gains `discountCode: string | null`.
  - `SUMMARY` selects `o.discount_code AS "discountCode"`. `SUMMARY` also feeds the list (`listOrders`, `listOrdersOfCustomer`) and the export rows (`listOrderExport`), so the field reaches `GET /api/orders` and the rows of `GET /orders`, as the spec intends.
  - `createOrder(pool, customerId, note, discountCode: string | null = null)` inserts the code. The default keeps the existing callers unchanged (`src/seed.ts:55`, `test/order-line-prices.test.ts`, which pass three arguments). The mapping from the empty string to `null` is done here: the insert uses `discountCode || null`.
- `src/orders/routes.ts`: `create` passes `discountCode` from `readNewOrder` to `createOrder`. The form `POST /orders` already sends its fields through `create`, so it gets the field too.
- Existing tests that compare the exact set of keys of a returned order gain `discountCode`, because the field is new. The CSV file itself stays as it is:
  - `test/orders.test.ts`, the test "keeps the API list as it was: the same fields, newest first": add `'discountCode'` to the `fields` list.
  - `test/orders-csv.test.ts`, the test "has one row per order, newest first, with the totals": the key list is that of the export rows, which come from `SUMMARY`, so add `'discountCode'` to it. The CSV output and its assertions do not change.
  - `test/emails.test.ts`: the complete `ORDER` object (typed `Order`) gains `discountCode: null`.
  - `test/sort.test.ts`: the `order()` helper (typed `ListedOrder`) gains `discountCode: null` in the object it builds.
- Create `test/discount-code.test.ts` (uses `startApp`, `newOrder`, `newProduct` and `placedOrder` from `test/helpers/`). Start the app with the invoice service, as `test/invoices.test.ts` does: `service = await startInvoiceService()` (from `test/helpers/invoice-service.ts`) and `app = await startApp({ invoiceServiceUrl: service.url })` in `beforeAll`, and stop both in `afterAll`.

Steps:
1. Write the tests first, in `test/discount-code.test.ts`:
   - `POST /api/orders` with `discountCode: 'FLYER-2026'` answers 201 with `discountCode: 'FLYER-2026'`. `GET /api/orders` lists the same value.
   - `POST /api/orders` with no code, and with `discountCode: '   '`, answers `discountCode: null` (both in the answer and in `GET /api/orders`).
   - A code of exactly 20 characters is accepted; a code of 21 characters answers 400 `invalid_input`, and no order is created.
   - Two draft orders for the same customer with identical lines, one with a code and one without. Add the same product lines to both, then place both (`POST /api/orders/:id/place`). Each answer of `place` has no `totalCents` (the `Order` type has none), so the comparison reads the order pages instead: `GET /orders/:id` of the two orders show the same totals text before they are invoiced. Then create an invoice for each (`POST /api/orders/:id/invoice`) and compare the invoices' `netCents`, `taxCents` and `totalCents` (the invoice answer carries these, as `test/invoices.test.ts` shows). The `lines` of the two orders have different ids, so compare only their quantity, unit price and tax rate (criterion 5). Start the invoice service the way `test/invoices.test.ts` does: `startInvoiceService()` from `test/helpers/invoice-service.ts` in `beforeAll`, stopped in `afterAll`.
   - An order created with no code shows `null` in `GET /api/orders`, which stands for an order made before the change (criterion 4).
2. Run `bash scripts/test.sh`. Expected: the new tests fail.
3. Make the changes listed above, including the key lists of the four existing tests.
4. Run `bash scripts/test.sh`. Expected: passes.
5. Commit: `Store the discount code of an order and return it in the API`.

## Task 3: the new-order form and the form POST

Files:
- `src/orders/pages.ts`, `newOrderPage`: add `<label>Discount code <input name="discountCode" maxlength="20" /></label>` after the note label.
- `test/discount-code.test.ts`: add cases.

Steps:
1. Write the tests first:
   - `GET /orders/new` contains an input named `discountCode` with `maxlength="20"`.
   - `POST /orders` (the form, with `customerId` and `discountCode` as form fields) redirects to `/orders/<id>`, and the order read through `GET /api/orders` has the code.
   - `POST /orders` with a 21-character code answers status 400, and its page text contains `Discount code is too long (at most 20 characters)`. No order is created: the count of orders for the customer is unchanged.
2. Run `bash scripts/test.sh`. Expected: the new cases fail.
3. Add the input to the form.
4. Run `bash scripts/test.sh`. Expected: passes.
5. Commit: `Add the discount code to the new-order form`.

## Task 4: the order page

Files:
- `src/orders/pages.ts`, `orderPage`: in the first `<dl>`, after the note entry, add `${order.discountCode && html`<dt>Discount code</dt><dd>${order.discountCode}</dd>`}`, the same pattern as `order.note`. The customer view uses the same `<dl>`, so customers see the code of their own orders, as the spec states.
- Create `test/order-page-discount-code.test.ts`, modelled on `test/order-page-warehouse.test.ts`.

Steps:
1. Write the tests first:
   - The order page of an order with code `FLYER-2026` matches `/<dt>Discount code<\/dt>\s*<dd>FLYER-2026<\/dd>/`.
   - The order page of an order with no code does not contain `Discount code`.
2. Run `bash scripts/test.sh`. Expected: the first case fails.
3. Add the entry to `orderPage`.
4. Run `bash scripts/test.sh`. Expected: passes.
5. Commit: `Show the discount code on the order page`.

## Task 5: the API documentation

Files:
- `docs/api.md`:
  - Row `POST /api/orders` in the orders table: the body becomes `{ "customerId": 1, "note": "", "discountCode": "" }`; the "What it does" cell says `note` and `discountCode` are optional, and that `discountCode` is at most 20 characters, with a blank value meaning no code.
  - The paragraph before the table that lists the order fields: add that every order answer, including each item of `GET /api/orders`, has `discountCode`: the stored code, or `null` when there is none.
  - Do not mention `GET /api/orders/:id`.

Steps:
Tests:
- Add a case to the `describe('API documentation')` block of `test/orders-csv.test.ts`: read `docs/api.md`; the `## Orders` section (up to `## Invoices`) contains `discountCode` in the `POST /api/orders` row, and contains the words `at most 20 characters`. This is the failing test to write first.

Steps:
1. Write the docs case above first. Run `bash scripts/test.sh`. Expected: the new case fails.
2. Edit the two places above in `docs/api.md`.
3. Run `bash scripts/test.sh`. Expected: passes.
4. Commit: `Document the discount code in the API`.

## Task 6: build and final check

This task writes no new test: it is the verification of Tasks 1 to 5 together.

Steps:
1. Run `npm run build`. Expected: passes.
2. Run `bash scripts/test.sh`. Expected: passes, including the migration, API, form, page and documentation tests of Tasks 1 to 5.
3. No commit is needed if nothing changed; otherwise commit `Fix the build after the discount code change`.

## Scope

Not in this plan, as the spec's non-goals say: prices, totals, invoices, shipping, the CSV export (`src/orders/csv.ts`), the list page `/orders` layout and sorting, e-mails, format validation of the code, and editing the code after creation. No file under `.claude/`, `.zforge/`, `.github/workflows/` or `zforge.yaml` changes.
