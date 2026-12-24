# Plan: customer price lists (issue-34)

Spec: `zforge-evidence/issue-34/spec.md` (latest revision, 2026-12-24T17:09:23Z). Tier: medium. Tasks: 6.

Project commands used by this plan: `bash scripts/test.sh` (type check, vitest, invoice-service pytest) and `npm run build`. Nothing else is run.

Conventions taken from the code:
- Store functions in `src/<area>/store.ts`, routes in `src/<area>/routes.ts`, registered in `src/app.ts` (`createApp`, the `routes` array).
- Input via `readText` and `readWhole` in `src/http/input.ts`; errors via `invalid`, `notFound`, `conflict` in `src/http/errors.ts`.
- Migrations are `db/migrations/NNN_name.sql`. The number for this change is `006` (the requester's revision): the file is `db/migrations/006_price_lists.sql`. `005` belongs to another change that lands first, so a gap in this branch is expected. Before building, check that no `006_*` file exists; if one does, stop and comment on the PR rather than picking a number silently.
- Tests use `startApp` (`test/helpers/app.ts`) for API calls and `createTestDatabase` (`test/helpers/database.ts`) for the database layer. Fixtures: `test/helpers/fixtures.ts` (`WIDGET`, `CUSTOMER`).
- Product price limit: `readWhole(fields, 'priceCents', ..., { min: 0, max: 10_000_000 })` in `src/products/store.ts`. The list price uses the same limit.
- `MAX_ID` in `src/http/input.ts` is the largest id; ids outside `1..MAX_ID` in a path or body are answered `not_found` (same as the `:id` rule in `docs/api.md`).

## Task 1: price lists exist, can be created, listed, and their names are unique

Files:
- Create `test/price-lists-store.test.ts`
- Create `db/migrations/006_price_lists.sql`
- Create `src/price-lists/store.ts`

Step 1, failing test first. In `test/price-lists-store.test.ts` (uses `createTestDatabase`, `afterAll` drops the database):
- `addPriceList(pool, 'Trade')` returns `{ id: expect.any(Number), name: 'Trade', prices: [] }`.
- `addPriceList(pool, '  Trade  ')` (after the first) rejects with an `AppError` whose `status` is 409 and `code` is `name_taken`; `listPriceLists(pool)` still has one list. `addPriceList` trims the name itself (see Step 2), so this test passes the untrimmed text straight to `addPriceList`, as the store is called by the route after `readPriceListName`, which also trims.
- `addPriceList(pool, 'trade')` rejects with `name_taken` (case-insensitive).
- `addPriceList(pool, 'Wholesale')` after `Trade` returns a list; `listPriceLists(pool)` returns `[Trade, Wholesale]` in that order (oldest first, by id), each with `prices: []`.
- `readPriceListName({ name: '   ' })` throws `invalid` (`code` `invalid_input`); same for `{ name: 5 }`, `{ name: 'a\u0000b' }`, `{ name: 'x'.repeat(201) }`, `{}`.
- `readPriceListName({ name: '  Trade  ' })` returns `'Trade'`.

Command: `bash scripts/test.sh`. Expected before the change: the test file fails to import `src/price-lists/store.ts` (module not found). Expected after Task 1: the new file passes; the whole run passes.

Step 2, implement:
- `db/migrations/006_price_lists.sql`:
  ```sql
  CREATE TABLE price_lists (
    id serial PRIMARY KEY,
    name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE UNIQUE INDEX price_lists_name_key ON price_lists (lower(name));
  CREATE TABLE price_list_prices (
    price_list_id integer NOT NULL REFERENCES price_lists (id),
    product_id integer NOT NULL REFERENCES products (id),
    price_cents integer NOT NULL CHECK (price_cents BETWEEN 0 AND 10000000),
    PRIMARY KEY (price_list_id, product_id)
  );
  ALTER TABLE customers ADD COLUMN price_list_id integer REFERENCES price_lists (id);
  ```
  The `price_list_prices` primary key is the unique key on `(price_list_id, product_id)`. `customers.price_list_id` is nullable with no default, so existing rows keep working.
- `src/price-lists/store.ts`:
  - `export interface PriceListPrice { productId: number; priceCents: number }`, `export interface PriceList { id: number; name: string; prices: PriceListPrice[] }`.
  - `readPriceListName(fields: Fields): string` = `readText(fields, 'name', 'Name')`.
  - `addPriceList(pool, name)`: the function trims `name` itself first (`name.trim()`), so it stores and compares the trimmed text whatever the caller passed. Then `INSERT INTO price_lists (name) VALUES ($1) ON CONFLICT (lower(name)) DO NOTHING RETURNING id, name`. If no row, throw `conflict('name_taken', 'Another price list already has the name.')`. Return `{ id, name, prices: [] }`. A concurrent duplicate gets no row from `ON CONFLICT DO NOTHING`, so it gets the same `name_taken` answer.
  - `listPriceLists(pool)`: one query for the lists `ORDER BY id`, one query for all prices `SELECT price_list_id, product_id, price_cents FROM price_list_prices ORDER BY price_list_id, product_id`, grouped in code into `prices` as `{ productId, priceCents }`.

Commit message: `Add price lists: table, unique name, create and list`

## Task 2: a product's price on a list is added or changed

Files:
- Modify `test/price-lists-store.test.ts` (add a `describe`)
- Modify `src/price-lists/store.ts`

Step 1, failing test first. Add to the test file, with one list `Trade` and product `WIDGET` added through `addProduct` from `src/products/store.ts`:
- `setPrice(pool, listId, { productId, priceCents: 590 })` returns the list with `prices: [{ productId, priceCents: 590 }]`.
- Calling it again with `priceCents: 640` returns the list with exactly one price, `640`.
- A price of `10_000_001`, `-1`, `1.5`, `'100'` or missing is refused by `readPrice` with `invalid_input`; `0` and `10_000_000` are accepted.
- An unknown product or an unknown list is refused with `not_found` and nothing is saved (`listPriceLists` shows no price).
- `readPrice({ productId: 1 })` with no price is `invalid_input`.

Command: `bash scripts/test.sh`. Expected before: `setPrice`/`readPrice` do not exist (type error and failing tests). Expected after: passes.

Step 2, implement in `src/price-lists/store.ts`:
- `readPrice(fields): { productId: number; priceCents: number }` (imports `readWhole` and `MAX_ID` from `src/http/input.ts`): `priceCents` by `readWhole(fields, 'priceCents', 'Price in cents', { min: 0, max: 10_000_000 })`; `productId` by `readWhole(fields, 'productId', 'Product', { max: Number.MAX_SAFE_INTEGER })`, so only a value that is not a whole number is `invalid_input`. Any whole number is passed on.
- Id rule (used for `productId`, `priceListId` and the path `:id`): a whole number outside `1..MAX_ID` is `not_found`, decided in the store before any query, so the database never sees an out-of-range integer. Example: `productId: 0`, `-1` or `2147483648` → `notFound('Product')`.
- `setPrice(pool, listId, price)`: if `listId` or `price.productId` is outside `1..MAX_ID`, throw `notFound` as above. Otherwise, in one statement `INSERT INTO price_list_prices (price_list_id, product_id, price_cents) VALUES ($1, $2, $3) ON CONFLICT (price_list_id, product_id) DO UPDATE SET price_cents = EXCLUDED.price_cents`. A foreign key violation (SQLSTATE `23503`) is mapped to `notFound('Price list or product')`. Then return the list: `SELECT id, name FROM price_lists WHERE id = $1` plus `SELECT product_id, price_cents FROM price_list_prices WHERE price_list_id = $1 ORDER BY product_id`, mapped to `{ id, name, prices: [{ productId, priceCents }] }`. Add this as a private helper `loadPriceList(pool, id)` in `src/price-lists/store.ts`, used by `setPrice`. If the list does not exist, throw `notFound('Price list')`.

Commit message: `Set the price of a product on a price list`

## Task 3: a customer is given a price list, the link can be removed, and customers show it

Files:
- Modify `src/customers/store.ts`
- Modify `test/price-lists-store.test.ts` (add a `describe`)
- Check and, if needed, modify existing tests that compare a whole customer object: `grep` for `toEqual` in `test/*.test.ts` that involves customers (for example `test/customer-page.test.ts`). Such a test may need `priceListId: null` added. Do not weaken any assertion.

Step 1, failing test first:
- `addCustomer` (existing) and `listCustomers` return objects with `priceListId: null`.
- `setCustomerPriceList(pool, customerId, 1)` returns the customer with `priceListId: 1`; `setCustomerPriceList(pool, customerId, null)` returns it with `priceListId: null`.
- Unknown customer: `notFound('Customer')`. Unknown list: `notFound('Price list')` (the foreign key violation `23503` is mapped to this). Nothing is changed in either case.
- `readPriceListId({ priceListId: 1 })` = 1; `{ priceListId: null }` = null; `{ priceListId: '1' }`, `{ priceListId: 1.5 }`, `{}` throw `invalid_input`.

Command: `bash scripts/test.sh`. Expected before: fails (`setCustomerPriceList` and `readPriceListId` missing, `priceListId` absent). Expected after: passes.

Step 2, implement in `src/customers/store.ts`:
- Add `price_list_id AS "priceListId"` to `COLUMNS`. Add `priceListId: number | null` to the `Customer` interface (not `NewCustomer`).
- `readPriceListId(fields: Fields): number | null` (imports `readWhole` from `src/http/input.ts`): `null` when `fields.priceListId === null`; otherwise `readWhole(fields, 'priceListId', 'Price list', { max: Number.MAX_SAFE_INTEGER })`. A value that is not a whole number (including a missing field) is `invalid_input`; any other whole number is passed on.
- `setCustomerPriceList(pool, id, priceListId)`: if `priceListId` is not `null` and is outside `1..MAX_ID`, throw `notFound('Price list')`; the same id rule applies to the customer `id`. Otherwise `UPDATE customers SET price_list_id = $2 WHERE id = $1 RETURNING ${COLUMNS}`. No row: `notFound('Customer')`. Foreign key violation `23503`: `notFound('Price list')`.

Commit message: `Give a customer a price list and show it on customers`

## Task 4: the HTTP calls

Files:
- Create `src/price-lists/routes.ts`
- Modify `src/app.ts` (import `priceListRoutes` and add it to the `routes` array after `customerRoutes`)
- Modify `src/customers/routes.ts` (add the call)
- Create `test/price-lists.test.ts`

Step 1, failing test first, in `test/price-lists.test.ts` (same shape as `test/catalogue.test.ts`: `startApp`, `beforeAll`/`afterAll`, `WIDGET`, `CUSTOMER` fixtures):
- AC1: `POST /api/price-lists` with `{ name: 'Trade' }` → 201 and `{ id, name: 'Trade', prices: [] }`.
- AC2: `GET /api/price-lists` → `{ priceLists: [...] }` including the list with `id`, `name`, `prices`.
- AC3: `POST /api/price-lists/:id/prices` with `{ productId, priceCents: 590 }` → the list with that price; the same product again at 640 → one price, 640.
- AC4: `POST /api/customers/:id/price-list` with `{ priceListId: 1 }` → the customer with `priceListId: 1`; `{ priceListId: null }` → `null`.
- AC5: `GET /api/customers` and `POST /api/customers` include `priceListId` (`null` for a new customer).
- AC6: `it.each` for a missing name, `{ name: 5 }`, `{ name: '   ' }`, `{ name: 'a\u0000b' }`, `{ name: 'x'.repeat(201) }` → 400 `invalid_input`, and `GET /api/price-lists` shows nothing new.
- AC7: `Trade` then ` trade ` → 409 `name_taken` with the message `Another price list already has the name.`; the existing list is unchanged.
- AC8: `it.each` for `priceCents` of `1.5`, `-1`, `10000001`, `'100'`, missing → 400 `invalid_input`; nothing saved.
- AC9: unknown list in the prices call → 404 `not_found`; unknown product → 404 `not_found`; unknown customer or unknown `priceListId` in the customer call → 404 `not_found`; `priceListId: 1.5` → 400 `invalid_input`; a `productId` or `priceListId` of `0`, `-1` or `2147483648` → 404 `not_found`; an id above 2147483647 in the path → 404 `not_found`.
- The shared checks apply: a foreign `Origin` on the POST calls → 403 `foreign_origin`; a body over 100 kB → 413 `too_large`; a non-JSON body → 400 `invalid_input`.
- A path with a wrong method (`GET /api/price-lists/1/prices`) → 404 `not_found`.

Command: `bash scripts/test.sh`. Expected before: the new calls answer 404 (no route). Expected after: all pass.

Step 2, implement:
- `src/price-lists/routes.ts`: `export const priceListRoutes: Route[]` with
  - `GET /api/price-lists` → `{ json: { priceLists: await listPriceLists(pool) } }`
  - `POST /api/price-lists` → `{ status: 201, json: await addPriceList(pool, readPriceListName(fields)) }`
  - `POST /api/price-lists/:id/prices` → `{ json: await setPrice(pool, id, readPrice(fields)) }`. Use the parsed `id` from the route context. Check the `:id` rule the router already applies (`findRoute` in `src/http/router.ts`); no new id parsing.
- `src/customers/routes.ts`: add
  - `POST /api/customers/:id/price-list` → `{ json: await setCustomerPriceList(pool, id, readPriceListId(fields)) }`.
  Note the order of checks: origin and body checks run before the handler, as they do for the other calls, and `readPriceListId` runs before the lookup.
- Route order in `src/app.ts`: the new routes must not shadow `/api/customers`.

Commit message: `Add the price list calls to the API`

## Task 5: docs

Files:
- Modify `docs/api.md`

Changes:
- New section `## Price lists` after `## Customers`, describing `GET /api/price-lists`, `POST /api/price-lists`, `POST /api/price-lists/:id/prices` with their bodies, answers (`prices` as `{ productId, priceCents }`, oldest first), and the rule that a name is unique ignoring case and surrounding spaces, with a JSON example.
- In `## Customers`: `GET /api/customers` and `POST /api/customers` return `priceListId` (`null` when none). Add `POST /api/customers/:id/price-list` with `{ "priceListId": 1 }` or `{ "priceListId": null }`.
- In `## Errors`: add the row `name_taken` | 409 | Another price list already has the name. | `POST /api/price-lists`. Update the `Calls` column for `invalid_input`, `too_large`, `foreign_origin`, `not_found`, `internal_error` to include the new calls (`POST /api/price-lists`, `GET /api/price-lists`, `POST /api/price-lists/:id/prices`, `POST /api/customers/:id/price-list`, `GET /api/customers`, `POST /api/customers` for `internal_error`).

Command: `bash scripts/test.sh` (the docs are not tested; run it to confirm nothing else broke). Expected: passes.

Commit message: `Document the price list calls`

## Task 6: whole check

Files: none changed unless a check fails.

Steps:
- `bash scripts/test.sh`: expected pass (type check, all vitest files, invoice-service pytest).
- `npm run build`: expected pass.
- Walk the acceptance criteria 1 to 11 in the spec against the tests; each must have a passing test or a doc section.

Commit message: none unless a fix is needed (`Fix the price list checks`).

## Acceptance criteria map

| Spec criterion | Task |
|---|---|
| 1 create | 1, 4 |
| 2 list | 1, 4 |
| 3 set price, one per product | 2, 4 |
| 4 give/remove list | 3, 4 |
| 5 `priceListId` in customers | 3, 4 |
| 6 name `invalid_input` | 1, 4 |
| 7 name `name_taken` | 1, 4 |
| 8 price `invalid_input` | 2, 4 |
| 9 `not_found` | 2, 3, 4 |
| 10 docs | 5 |
| 11 tests and build | 6 |

## Notes for the build

- No production code is written in the planning stage; the build follows this plan with tests first.
- No formatting step: zforge formats the change's files.
- The migration is `db/migrations/006_price_lists.sql` (requester's revision; `004_outbox.sql` already exists on the branch and `005` is reserved for another change).
- Ordering risk: `src/db/migrate.ts` refuses a migration numbered before one that already ran. If the `005` change lands after this one has been applied to a database, the migrate step fails there. The build does not work around this; it is for the requester to sequence the two changes, and the build's final message must mention it.
- The tests get the database address through the existing test helpers (`databaseUrl()` in `src/db/url.ts`), which read the environment; do not hard-code a value.
- Do not edit `.claude/**`, `.zforge/**`, `zforge.yaml` or `.github/workflows/**`.

## Revision log

- 2026-12-24 (revise, requested by iAveshh): migration number changed from 004 to 006 (`db/migrations/006_price_lists.sql`); `addPriceList` trims the name itself and the test with `'  Trade  '` now passes through `addPriceList` directly, with `readPriceListName` checked separately.
