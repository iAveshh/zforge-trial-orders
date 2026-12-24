# Plan: Order e-mails outbox (issue-52)

Tier: medium. Tasks: 6. Each task ends with `bash scripts/test.sh` passing (typecheck, all tests, invoice service tests). Task 6 also runs `npm run build`. Install step, if needed: `bash scripts/install.sh` (no other project command is used).

Before Task 1: run `bash scripts/install.sh` once on a fresh checkout, because `scripts/test.sh` runs the Python invoice service tests from `.venv`. The database URL comes from the environment through `src/db/url.ts` (the `ZFORGE_DB_*` variables); nothing is hard-coded.

Test file for the new behaviour: `test/emails.test.ts` (new). Tests use `createTestDatabase()` from `test/helpers/database.ts` or `startApp()` from `test/helpers/app.ts`. The HTTP-based file calls `afterAll(() => app.stop())`, as the existing tests do. Every test that creates its own database with `createTestDatabase()` calls `drop()` in a `finally`. Helpers `newOrder`, `placedOrder`, `newProduct`, `stockOf`, `SHIPMENT` come from `test/helpers/orders.ts`.

Acceptance criteria covered: AC1 (task 3), AC2 (task 4), AC3 (tasks 3, 4 and 5), AC4 (task 4), AC5 to AC8 (task 6). Migration and status check support AC1 and AC2 (task 1).

## Task 1: Outbox table

Files: `db/migrations/004_outbox.sql` (new), `test/emails.test.ts` (new).

1. Write the failing test first. In `test/emails.test.ts`, with `createTestDatabase()`, check that `INSERT INTO emails (order_id, to_address, subject, body)` for an existing order stores `status = 'waiting'` and that `status = 'sent'` is refused by the check constraint. Use a customer and order created with `db.pool` SQL (insert customer, insert order), not the HTTP API.
2. Run `bash scripts/test.sh`. Expected result: the new test fails because table `emails` does not exist.
3. Create `db/migrations/004_outbox.sql`:
   ```sql
   CREATE TABLE emails (
     id serial PRIMARY KEY,
     order_id integer NOT NULL REFERENCES orders,
     to_address text NOT NULL,
     subject text NOT NULL,
     body text NOT NULL,
     status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting')),
     created_at timestamptz NOT NULL DEFAULT now()
   );
   ```
   No index in this change.
4. Run `bash scripts/test.sh`. Expected result: passes. If an existing test asserts the list of migrations, update that assertion in this task.
5. Commit: `Add the outbox table for order e-mails (issue-52)`.

## Task 2: Pure e-mail text

Files: `src/orders/emails.ts` (new), `test/emails.test.ts`.

1. Failing test first: `placedEmail(order)` returns `{ subject, body }` where the subject contains `order.id` and the body is non-empty; `shippedEmail(order, shipment)` returns a body that contains `shipment.carrier` and `shipment.trackingCode` exactly. Build the order object literally in the test (type `Order` from `src/orders/store.ts`, lines empty, shipment set).
2. Run `bash scripts/test.sh`. Expected result: fails because the module does not exist.
3. Create `src/orders/emails.ts`:
   - `export function placedEmail(order: Order): { subject: string; body: string }`: subject `Order ${order.id} has been placed`; body is plain text stating the order number and `order.deliveryDate` when set.
   - `export function shippedEmail(order: Order, shipment: Shipment): { subject: string; body: string }`: subject `Order ${order.id} has shipped`; body is plain text with `shipment.carrier` and `shipment.trackingCode` as stored. No HTML is produced.
   - Import `Order` and `Shipment` as types only, from `./store.js`.
4. Run `bash scripts/test.sh`. Expected result: passes.
5. Commit: `Write the text of the placed and shipped e-mails (issue-52)`.

## Task 3: Store the placed e-mail in the place transaction

Files: `src/emails/store.ts` (new), `src/orders/store.ts`, `test/emails.test.ts`.

1. Failing test first: after `placedOrder(app, product.id)` (through HTTP), `SELECT order_id, to_address, subject, body, status FROM emails` (via `app.db.pool`) has exactly one row for that order; `to_address` equals the customer's `email` (`CUSTOMER` fixture in `test/helpers/fixtures.ts`); `subject` and `body` are non-empty; `status` is `waiting`.
2. Run `bash scripts/test.sh`. Expected result: fails because no row is written.
3. Create `src/emails/store.ts` with:
   - `type Queryable = pg.Pool | pg.PoolClient`.
   - `export async function insertEmail(db: Queryable, orderId: number, text: { subject: string; body: string }): Promise<void>`: one statement `INSERT INTO emails (order_id, to_address, subject, body) SELECT o.id, c.email, $2, $3 FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.id = $1`. This reads the address in the same transaction. If no row is inserted, throw `notFound('Order')` (from `src/http/errors.ts`).
   - `listEmails` is added in task 6.
4. In `src/orders/store.ts`, change `placeOrder` so that inside the existing `inTransaction` callback, after the `UPDATE`, it calls `const order = await getOrder(client, id)`, then `await insertEmail(client, id, placedEmail(order))`, then returns `order`. Import `insertEmail` from `../emails/store.js` and `placedEmail` from `./emails.js`.
5. Run `bash scripts/test.sh`. Expected result: passes; the existing order tests still pass.
6. Commit: `Save the placed e-mail in the place transaction (issue-52)`.

## Task 4: Store the shipped e-mail and check the no-e-mail cases

Files: `src/orders/store.ts`, `test/emails.test.ts`.

1. Failing tests first:
   - Ship a placed order through HTTP (`POST /api/orders/:id/ship` with `SHIPMENT`). Expected: exactly one further row for that order, `status` `waiting`, and the body contains `SHIPMENT.carrier` and `SHIPMENT.trackingCode`.
   - Ship an order without enough stock: the response is 409 `not_enough_stock`, and the e-mail count for that order stays at the value after placing (zero shipped rows).
   - Cancel a placed order and add a line to a draft: no row is written for these calls.
2. Run `bash scripts/test.sh`. Expected result: only the shipped-e-mail test fails (no e-mail is written by `shipOrder` yet). The not-enough-stock test and the cancel and add-line tests already pass, because the code writes no e-mail on those paths; they are regression guards, so they must pass before and after this task.
3. In `shipOrder`, inside the existing `inTransaction` callback, after the `INSERT INTO shipments` and the status `UPDATE`, call `const order = await getOrder(client, id)`, then `await insertEmail(client, id, shippedEmail(order, order.shipment!))` (the shipment was inserted in this transaction, so it is set), then return `order`. Import `shippedEmail` from `./emails.js`. Do not change `cancelOrder` or `addLine`.
4. Run `bash scripts/test.sh`. Expected result: passes.
5. Commit: `Save the shipped e-mail in the ship transaction (issue-52)`.

## Task 5: Atomicity of the e-mail with its order change (tests only)

Files: `test/emails.test.ts`. No production code changes in this task.

1. Write the tests with their own database: `const db = await createTestDatabase()`, with `await db.drop()` in a `finally`. Install a failing trigger in that database only: a PL/pgSQL function that runs `RAISE EXCEPTION 'forced e-mail failure'` and a `BEFORE INSERT ON emails` trigger that calls it. This is a test-only fault; no production hook is added.
2. Test A (place), set up with SQL on `db.pool` only: insert one customer, one product and one draft order with one line in `order_lines`. Call `placeOrder(db.pool, orderId)` first with no trigger, to be sure the setup works, then reset the order to `draft` and clear `placed_at` and the `emails` row with SQL, install the trigger, and call `placeOrder` again. It rejects. Then the order `status` is `draft`, `placed_at` is null, and the product stock is unchanged.
3. Test B (ship): using the same setup, place the order without the trigger, then install the trigger and call `shipOrder(db.pool, orderId, carrier, code)`; it rejects. Then the order `status` is `placed`, the product stock is unchanged, and `SELECT count(*) FROM shipments WHERE order_id = $1` is 0.
4. Run `bash scripts/test.sh`. Expected result: passes. If Test A or Test B fails, stop the build at this task. Do not edit production code to make it pass; report the failing output in a PR comment, because a boundary fault needs a new task approved by a person.
5. Commit: `Test that a failed e-mail insert rolls back the order change (issue-52)`.

## Task 6: List endpoint, route and build

Files: `src/emails/store.ts`, `src/emails/routes.ts` (new), `src/app.ts`, `test/emails.test.ts`.

1. Failing tests first, through HTTP with `startApp()`:
   - `GET /api/emails` on an empty database returns status 200 and `{ emails: [] }`.
   - After placing two orders, the response is `{ emails: [...] }` with two items, newest first (the item with the larger `id` first). Each item has exactly the keys `id`, `orderId`, `to`, `subject`, `body`, `status`.
2. Run `bash scripts/test.sh`. Expected result: fails because the route does not exist (404).
3. In `src/emails/store.ts` add `export async function listEmails(pool: pg.Pool)` with `SELECT id, order_id AS "orderId", to_address AS "to", subject, body, status FROM emails ORDER BY id DESC`. Order by `id` alone (not `created_at`), as the spec explains.
4. Create `src/emails/routes.ts` exporting `emailRoutes: Route[]` with one route `{ method: 'GET', path: '/api/emails', handle: async ({ pool }) => ({ json: { emails: await listEmails(pool) } }) }`. No extra access check, as for `GET /api/orders`.
5. In `src/app.ts`, import `emailRoutes` and add it to the `routes` array after `invoiceRoutes`.
6. Run `bash scripts/test.sh`. Expected result: passes.
7. Run `npm run build`. Expected result: passes.
8. Add to `docs/api.md`, under a new `## E-mails` section after `## Invoices`: `GET /api/emails` returns `{ "emails": [ ... ] }`, newest first, each with `id`, `orderId`, `to`, `subject`, `body` and `status`; `status` is `"waiting"` for every e-mail in this version, because nothing sends them yet. Documentation only; no test.
9. Run `bash scripts/test.sh` again. Expected result: passes.
10. Commit: `Add GET /api/emails and document it (issue-52)`.

## Out of scope for this plan

No sending, no e-mail page, no other events, no change to the invoice service, pricing or delivery rules, and no change to `zforge.yaml`, `.claude/**`, `.zforge/**` or `.github/workflows/**`.
