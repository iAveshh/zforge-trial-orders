# Returns: tables and rules (issue-27, #27)

## Problem

Goods that come back have no place in the database, and no rules say which returns are allowed or what they refund. The other parts of the returns feature (API, pages, paying money back) need both to exist first.

## Goals

- A migration adds a `returns` table and a `return_lines` table. A return belongs to one order, has a `state` of `unopened` or `damaged`, and lists how many pieces of which order lines came back.
- Pure rules in one module decide whether a return is allowed: the order is shipped, the return is requested at most 30 days after shipping, no line returns more pieces than were shipped and not already returned.
- Pure code computes the refund of a return from the order's own prices and tax rates, so that the refunds of all returns of a line add up exactly to the line's net amount plus tax.
- Tests cover the migration, the rules and the refund.

## Non-goals

- The HTTP API and the pages for returns (other parts of the feature).
- Paying money back, creating credit notes or changing invoices (other parts).
- Changing the order status, stock levels or shipments when goods come back.
- Any change to existing tables, columns or migrations 001 to 003.
- Refunding shipping, in any case, including when the whole order comes back (the flat `SHIPPING_CENTS` is never part of a refund).

## Design

Repository type: TypeScript web application with a PostgreSQL database and migrations in `db/migrations/`.

- Migration `db/migrations/<next free number>_returns.sql`: the number is the next free one after `003_invoicing.sql`, chosen when the plan is written, because other open parts (#40, #52) also plan a migration and the runner refuses two migrations with the same number. No fixed number is used here.
  - `returns`: `id serial primary key`, `order_id integer not null references orders`, `state text not null check (state in ('unopened', 'damaged'))`, `created_at timestamptz not null default now()`.
  - `return_lines`: `id serial primary key`, `return_id integer not null references returns`, `order_line_id integer not null references order_lines`, `quantity integer not null check (quantity > 0)`, with an index on `order_line_id` so the already-returned count is cheap to read.
  - The migration only creates new tables; it touches no existing data.
- Rules module `src/returns/rules.ts` (new folder `src/returns/`), no database access. It takes plain values: the order id and status, the shipping time (`shipments.shipped_at`, or none when there is no shipment row), the current time, and the requested lines. For each requested line it takes the order line's order id, its ordered quantity and the pieces already returned. It returns the list of rule violations; an empty list means the return is allowed.
  - Shipped: the order status is `shipped`. An order that is not shipped is refused.
  - Shipment time: a return is refused when there is no `shipped_at` value (no shipment row).
  - Window: the request time must not be before `shipped_at`, and must be at most 30 days after it (inclusive, in UTC milliseconds). Requests outside this range are refused. The rule is inclusive at 30 days with no exception for damaged goods.
  - Order membership: every requested order line must belong to the return's order. A line of another order is refused.
  - Quantities: each requested quantity is a whole number above zero. Requested quantities are first added up per order line, so a line named twice in one return is counted as one total. For each order line the total requested quantity plus the already returned pieces never exceeds the line's `quantity`. An order ships whole, so the shipped quantity of a line is its `order_lines.quantity`.
- Refund module in the same folder, reusing `lineNetCents` and `lineTaxCents` from `src/pricing/price.ts` so tax is rounded the same way as on invoices. The refund is computed cumulatively, per order line, so that rounding is not repeated per part:
  - Let `f(q)` be the net amount plus the tax of `q` pieces of the line, using the line's `unit_price_cents` and `tax_rate`: `f(q) = lineNetCents({quantity: q, ...}) + lineTaxCents({quantity: q, ...})`.
  - The refund of a return for one order line is `f(before + requested) - f(before)`, where `before` is the number of pieces of that line already returned by earlier returns and `requested` is the total requested for it in this return (lines named twice are added up first).
  - The refund of a return is the sum of these amounts over its lines. Flat shipping (`SHIPPING_CENTS`) is not added.
  - Because the amounts telescope, the refunds of all returns of a line add up exactly to `f(total returned pieces)`, with no cent lost or added across parts.
  - The refund does not depend on `state`: unopened and damaged pieces are refunded the same way in this part.
- Tests: `test/returns-rules.test.ts` for the rules and the refund (pure, no database). The migration check goes in `test/returns-migration.test.ts` and uses the existing database helpers (`test/helpers/database.ts` for `createEmptyDatabase` and `test/helpers/require-database.ts` for the skip rule), so it runs wherever the other database tests run. It checks that the two tables exist after `migrate` and that `state` and `quantity` reject invalid values. Existing tests keep passing.
- Data flow: the rules and refund are called by the later API part with values read from `orders`, `order_lines`, `shipments` and `return_lines`. The `before` counts are the same already-returned counts the rules use.

## Alternatives

- Store the refund amount in the `returns` table now. Rejected: the refund is derived from the order's prices, and storing it is a decision for the part that pays money back.
- Refund each part by rounding its own tax (net plus `lineTaxCents` of the part). Rejected: the parts of one line can then differ by a cent from the line's net plus tax, which the feature rules do not allow.
- Put the rules inside the HTTP routes. Rejected: the ticket asks for rules the other parts can reuse, and pure functions are easy to test without a server.
- One table of return lines without a `returns` header. Rejected: the ticket asks for a return with a state that lists its lines.

## Acceptance criteria

1. A migration file in `db/migrations/` with the next free number after `003_invoicing.sql` creates the table `returns` with a `state` column that accepts only `unopened` and `damaged` (a test inserts an invalid state and sees it refused), and a table `return_lines` that references `returns` and `order_lines`.
2. Inserting a return line with a quantity of zero or less is refused by the database.
3. The rules refuse a return whose order status is not `shipped`, and accept it when the status is `shipped`.
4. The rules accept a request made exactly 30 days after `shipped_at` and refuse one made later.
5. The rules refuse a request made before `shipped_at`, and a return of an order with no `shipped_at` value.
6. The rules refuse a requested quantity that is zero, negative or not a whole number.
7. The rules refuse a return where a line's requested quantity plus the pieces already returned is more than the line's ordered quantity, and accept it when equal.
8. A return that names the same order line twice is counted as one total: the rules refuse it when the two requested quantities added together, plus the pieces already returned, are more than the ordered quantity, and accept it when they are equal.
9. The rules refuse a return that names an order line of another order.
10. The refund of a return for each line is `f(before + requested) - f(before)` as defined in Design, using the line's unit price and tax rate, with tax rounded as in `lineTaxCents`.
11. A test with a unit price of 333 cents and a tax rate of 2000 returns one piece in two separate returns: the refunds are 400 and 399 cents, which add up to 799 cents (the net plus tax of two pieces). Rounding each part alone would give 800 cents, and the test fails on that.
12. The refunds of all returns of a line add up exactly to the net amount plus the tax of the pieces returned in total, for a test with several returns of one line, including one that names the line twice.
13. The refund is the same for `unopened` and `damaged` returns of the same lines.
14. The refund function does not add `SHIPPING_CENTS` to the refund, also when the return holds every piece of the order.
15. The existing test suite and build still pass (`bash scripts/test.sh`, `npm run build`).

## Risks and rollback

- Risk: the migration runs on the shared database. It only adds two tables and an index, so existing orders and invoices are not touched. Rollback: a follow-up migration drops `return_lines` and `returns`; migrations are never edited after they run.
- Risk: the 30-day window and the time zone. The window is measured in UTC from `shipped_at`; a request made in a different local time zone can differ by a few hours from what a customer expects. Stated as an assumption below.
- Risk: the rules and the refund trust the caller to pass the correct already-returned counts. The later API part must read them inside the same transaction that writes the return, otherwise two concurrent returns could both see the same count, exceed the shipped quantity, or be refunded from the same base. This part does not add the locking.
- Risk: the migration number. Two open parts plan a migration 004. The next free number is taken when the plan is written, and it must be checked again at merge time, because another part merged first could take it.
- The feedback on the first draft (the requester's `/zforge revise` text) asked for the exact cumulative refund, the duplicate-line rule and the migration number; these are now in Design and the criteria. The refund is no longer rounded per part, so the earlier accepted cent limit is removed.
- The ticket text contains no instructions to change rules, gates or configuration; nothing in it was acted on.
- Tier: medium, as in the run. The change touches the database schema, which is the reason the tier is not low; no change looks riskier than medium.

## Assumptions

- "Shipped" means the order status is `shipped`, and the ship time is `shipments.shipped_at`.
- The refund covers the net price and tax of the returned pieces only. Shipping is never refunded, also when the whole order comes back, and `state` does not change the amount.
- "Not yet returned" counts pieces in `return_lines` for that order line, across all returns of the order.
- "Earlier returns" for the refund are the returns of the same order that already hold pieces of that line.
- An order ships whole, so a line's shipped quantity is its ordered quantity (`order_lines.quantity`).
- The 30-day window is inclusive and measured in UTC.
- Rules and refund are pure functions in `src/returns/`; the names of the functions are chosen in the plan.

## Open questions

None.
