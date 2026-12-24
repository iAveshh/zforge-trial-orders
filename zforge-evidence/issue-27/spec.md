# Returns: tables and rules (issue-27, #27)

## Problem

Goods that come back have no place in the database, and no rules say which returns are allowed or what they refund. The other parts of the returns feature (API, pages, paying money back) need both to exist first.

## Goals

- A migration adds a `returns` table and a `return_lines` table. A return belongs to one order, has a `state` of `unopened` or `damaged`, and lists how many pieces of which order lines came back.
- Pure rules in one module decide whether a return is allowed: the order is shipped, the return is requested at most 30 days after shipping, no line returns more pieces than were shipped and not already returned.
- Pure code computes the refund of a return from the order's own prices and tax rates.
- Tests cover the migration, the rules and the refund.

## Non-goals

- The HTTP API and the pages for returns (other parts of the feature).
- Paying money back, creating credit notes or changing invoices (other parts).
- Changing the order status, stock levels or shipments when goods come back.
- Any change to existing tables, columns or migrations 001 to 003.

## Design

Repository type: TypeScript web application with a PostgreSQL database and migrations in `db/migrations/`.

- Migration `db/migrations/004_returns.sql` (the next number after `003_invoicing.sql`):
  - `returns`: `id serial primary key`, `order_id integer not null references orders`, `state text not null check (state in ('unopened', 'damaged'))`, `created_at timestamptz not null default now()`.
  - `return_lines`: `id serial primary key`, `return_id integer not null references returns`, `order_line_id integer not null references order_lines`, `quantity integer not null check (quantity > 0)`, with an index on `order_line_id` so the already-returned count is cheap to read.
  - The migration only creates new tables; it touches no existing data.
- Rules module `src/returns/rules.ts` (new folder `src/returns/`), no database access. It takes plain values: the order id and status, the shipping time (`shipments.shipped_at`, or none when there is no shipment row), the current time, and for each requested line the order line's order id, its ordered quantity and the pieces already returned. It returns the list of rule violations; an empty list means the return is allowed.
  - Shipped: the order status is `shipped`. An order that is not shipped is refused.
  - Shipment time: a return is refused when there is no `shipped_at` value (no shipment row).
  - Window: the request time must not be before `shipped_at`, and must be at most 30 days after it (inclusive, in UTC milliseconds). Requests outside this range are refused.
  - Order membership: every requested order line must belong to the return's order. A line of another order is refused.
  - Quantities: each requested quantity is a whole number above zero, and for each order line the requested quantity plus the already returned pieces never exceeds the line's `quantity`. An order ships whole, so the shipped quantity of a line is its `order_lines.quantity`.
- Refund module in the same folder, reusing `lineNetCents` and `lineTaxCents` from `src/pricing/price.ts` so tax is rounded the same way as on invoices. The refund of a return is the sum over its lines of the net amount plus the tax of the returned pieces, using each order line's `unit_price_cents` and `tax_rate`. Flat shipping (`SHIPPING_CENTS`) is not refunded. The refund does not depend on `state` in this part.
- Tests: `test/returns-rules.test.ts` for the rules and the refund (pure, no database). The migration check goes in `test/returns-migration.test.ts` and uses the existing database helpers (`test/helpers/database.ts` for `createEmptyDatabase` and `test/helpers/require-database.ts` for the skip rule), so it runs wherever the other database tests run. It checks that the two tables exist after `migrate` and that `state` and `quantity` reject invalid values. Existing tests keep passing.
- Data flow: the rules and refund are called by the later API part with values read from `orders`, `order_lines`, `shipments` and `return_lines`.

## Alternatives

- Store the refund amount in the `returns` table now. Rejected: the refund is derived from the order's prices, and storing it is a decision for the part that pays money back.
- Put the rules inside the HTTP routes. Rejected: the ticket asks for rules the other parts can reuse, and pure functions are easy to test without a server.
- One table of return lines without a `returns` header. Rejected: the ticket asks for a return with a state that lists its lines.

## Acceptance criteria

1. A migration file `db/migrations/004_returns.sql` creates the table `returns` with a `state` column that accepts only `unopened` and `damaged`, and a table `return_lines` that references `returns` and `order_lines`.
2. Inserting a return line with a quantity of zero or less is refused by the database.
3. The rules refuse a return whose order status is not `shipped`, and accept it when the status is `shipped`.
4. The rules accept a request made exactly 30 days after `shipped_at` and refuse one made later.
5. The rules refuse a request made before `shipped_at`, and a return of an order with no `shipped_at` value.
6. The rules refuse a requested quantity that is zero, negative or not a whole number.
7. The rules refuse a return where a line's requested quantity plus the pieces already returned is more than the line's ordered quantity, and accept it when equal.
8. The rules refuse a return that names an order line of another order.
9. The refund function returns the sum of the net amount and the tax of the returned pieces for each line, using each line's unit price and tax rate, with tax rounded as in `lineTaxCents`.
10. The refund function does not add `SHIPPING_CENTS` to the refund.
11. The existing test suite and build still pass (`bash scripts/test.sh`, `npm run build`).

## Risks and rollback

- Risk: the migration runs on the shared database. It only adds two tables and an index, so existing orders and invoices are not touched. Rollback: a follow-up migration drops `return_lines` and `returns`; migrations are never edited after they run.
- Risk: the 30-day window and the time zone. The window is measured in UTC from `shipped_at`; a request made in a different local time zone can differ by a few hours from what a customer expects. Stated as an assumption below.
- Risk: refunds of damaged returns may need a different amount. Not decided here; see open questions.
- Risk: the rules trust the caller to pass the correct already-returned counts. The later API part must read them inside the same transaction that writes the return, otherwise two concurrent returns could exceed the shipped quantity. This part does not add the locking.
- Accepted limit: the refund is computed per return, so when one order line is returned in several parts, the parts can differ by a cent from the tax of the whole line. The refund of each return is computed as stated; this part does not reconcile parts with the invoice.
- The ticket text contains no instructions to change rules, gates or configuration; nothing in it was acted on.
- Tier: medium, as in the run. The change touches the database schema, which is the reason the tier is not low; no change looks riskier than medium.

## Assumptions

- "Shipped" means the order status is `shipped`, and the ship time is `shipments.shipped_at`.
- The refund covers the net price and tax of the returned pieces only. Shipping is not refunded, and `state` does not change the amount.
- "Not yet returned" counts pieces in `return_lines` for that order line, across all returns of the order.
- An order ships whole, so a line's shipped quantity is its ordered quantity (`order_lines.quantity`).
- The 30-day window is inclusive and measured in UTC.
- Rules and refund are pure functions in `src/returns/`; the names of the functions are chosen in the plan.

## Open questions

- Should a `damaged` return be refunded less than an `unopened` one? Not specified; this part refunds the same amount for both.
- Should a return be allowed after the 30 days when the goods are damaged? Not specified; the rule is strict as written.
- Should the refund include shipping when the whole order comes back? Not specified; the spec says no.
