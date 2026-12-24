# Order e-mails: outbox (issue-52, #52)

## Problem

Customers call to ask whether we have their order. The application should write the e-mail that tells the customer about each step, so that the message exists and can be looked up even before anything sends it. The ticket asks only for writing (an outbox); sending is out of scope.

## Goals

- When an order is placed, one e-mail to the customer is saved: the customer's address, a subject, a text body and the state `waiting`.
- When an order ships, one e-mail to the customer is saved in the same way. Its body names the carrier and the tracking code.
- Each e-mail is saved in the same database transaction as the change of the order that caused it: both are stored, or neither is.
- `GET /api/emails` returns `{ "emails": [ ... ] }`, newest first, each item with `id`, `orderId`, `to`, `subject`, `body` and `status`.

## Non-goals

- Sending e-mails, retrying them, or moving them out of `waiting`. Every stored e-mail keeps the state `waiting` in this change.
- E-mails for other events (draft created, cancelled, invoiced). Only placing and shipping write an e-mail.
- A page in the web interface for the e-mails. The API is enough for this change.
- Changes to the invoice service, pricing or delivery-date rules.

## Design

Outbox table, written inside the existing order transactions.

- Migration `db/migrations/004_outbox.sql` creates table `emails`: `id serial primary key`, `order_id integer not null references orders`, `to_address text not null`, `subject text not null`, `body text not null`, `status text not null default 'waiting' check (status in ('waiting'))`, `created_at timestamptz not null default now()`. An index on `created_at` is not needed for the first version. The `status` check keeps the column to the one state this change uses; a later change that sends e-mails widens it in its own migration.
- `to_address` is the customer's e-mail address (`customers.email`), read in the same transaction.
- `src/orders/store.ts`: `placeOrder` and `shipOrder` each insert one row into `emails` inside their existing transaction, after the order is updated (and, for shipping, after the shipment row is inserted), so a failure in any step rolls back all of them. Cancelling and adding lines write nothing.
- The text is built by a small pure function in the new module `src/orders/emails.ts`: `placedEmail(order)` and `shippedEmail(order, shipment)`. The subject names the order number (its `id`). The shipping body contains the carrier and the tracking code exactly as stored in `shipments`.
- The new module `src/emails/store.ts` holds `listEmails(pool)`: `SELECT id, order_id AS "orderId", to_address AS "to", subject, body, status FROM emails ORDER BY id DESC`. The order is by `id` alone, because `id` is assigned in insertion order and `created_at` is the start time of a transaction, so two concurrent transactions could invert it.
- The new file `src/emails/routes.ts` is registered with the other routers in `src/app.ts` and adds `GET /api/emails`, returning `{ emails }`. It has the same access as `GET /api/orders`: no extra check is added.
- `docs/api.md` (which exists) gets a short entry for `GET /api/emails`.
- Tests: an integration test for `placeOrder` and `shipOrder` checks that one row exists after each, and that the shipping body contains the carrier and tracking code. A failure test makes the `emails` insert itself fail (for example by a forced error thrown after the insert, through a test hook or a stubbed store call) and checks that the order status, the stock and the shipment are unchanged afterwards. A shipment failure for not enough stock is also tested; it leaves no e-mail row. A route test checks the response shape and the newest-first order.

Repository type: a TypeScript web application with a PostgreSQL database and numbered SQL migrations. The change adds one migration, one store module, one route and tests. No new dependency.

## Alternatives

- Write the e-mail from the HTTP handler after the transaction ends. Rejected: a crash between the two steps would leave an order without its e-mail, which breaks requirement 2.
- Put the e-mail in a separate background job reading the order table. Rejected: more moving parts, and the ticket asks for the e-mail to be saved together with the change.
- Store the text in a template file. Rejected for now: two short texts do not need a template system, and a pure function is easy to test.

## Acceptance criteria

1. When an order is placed, exactly one row is saved in `emails` for that order with `to` equal to the customer's stored e-mail address, a subject and a body each containing at least one character, and `status` equal to `waiting`. The address is never empty, because `customers.email` is `NOT NULL` and is checked when the customer is created.
2. When an order is shipped, exactly one further row is saved for that order with the same fields, and its body contains the carrier and the tracking code of the shipment.
3. The placing or shipping of an order and its e-mail are saved in one transaction: if the order change fails (for example not enough stock on shipping), no e-mail row is saved for it; and if the e-mail insert itself fails, the order status, the stock and the shipment are unchanged.
4. Cancelling an order and adding lines to a draft save no e-mail.
5. `GET /api/emails` responds with status 200 and a JSON object `{ "emails": [ ... ] }`.
6. Each item of `emails` has the keys `id`, `orderId`, `to`, `subject`, `body` and `status`.
7. The items are ordered newest first by `id`, so a later e-mail appears before an earlier one.
8. `GET /api/emails` returns an empty list when no e-mail has been saved.

## Risks and rollback

- Risk: the transaction boundary is missed and an e-mail is saved without its order change. Mitigation: the insert is placed inside the same `inTransaction` callback as the order update, and acceptance criterion 3 is covered by a test that forces a failure.
- Risk: the shipping text carries untrusted content. The carrier and tracking code are typed by staff and stored as text; they are placed in the body as plain text. No HTML is produced, and the body is returned as JSON only.
- Risk: the migration fails on existing data. The migration only creates a new table, so existing rows are not touched.
- Rollback: revert the commit and drop table `emails` in a follow-up migration. No other table changes.
- The ticket text contains no instruction to change gates, config or secrets; none is acted on.
- The change is medium risk as classified. It touches the order transactions, which is the reason it is not low.

## Assumptions

- "The customer's address" means the customer's e-mail address (`customers.email`), not the postal address.
- The subject and body are in English, matching the existing UI.
- The e-mail is written for each placing and each shipping; re-placing a placed order is not possible today, so no duplicate arises from the state machine.
- The `to` field name in the API is the one the ticket gives; the database column is `to_address`.

## Open questions

- None for this stage. Which texts the customer should see may be refined in a later ticket once the sending step exists.
