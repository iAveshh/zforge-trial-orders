# Save where an order came from (issue-98, #98)

## Problem

The shop does not know how many orders come by phone, by e-mail or through the web. Every order has to say where it came from so that this can be counted later.

## Goals

- Every order carries a `source` with one of the values `phone`, `email` or `web`.
- The new-order form and `POST /api/orders` accept `source`. When it is left out, the source is `phone`. Any other value is refused with 400 `invalid_input`.
- The order in the API shows `source`, and the order page shows it.
- Orders that exist before this change count as `phone`.

## Non-goals

- No report or count of orders by source. The ticket puts the report out of scope; it is a later change.
- No way to change the source of an order after it is created.
- No change to the CSV export of orders (`GET /api/orders.csv`); its columns stay as they are.
- No change to prices, stock, invoices or returns.

## Design

- **Schema.** A new migration `db/migrations/017_order_source.sql` adds `source text NOT NULL DEFAULT 'phone' CHECK (source IN ('phone', 'email', 'web'))` to `orders`. The default fills every existing row with `phone`, so no backfill step is needed.
- **Input.** `src/orders/input.ts` reads `source` next to `customerId` and `note` in `readNewOrder`. An absent field or `null` means `phone`. Any other value, including an empty string, a value of another case (for example `Phone`), or a non-string, is refused as `invalid_input` (400) and nothing is created. The check runs before the customer lookup, so the error does not depend on the customer.
- **Store.** `createOrder` in `src/orders/store.ts` takes the source and inserts it. The `SUMMARY` query and the order detail query select `source`, so `GET /api/orders`, `GET /api/orders/:id` and the order-creation answer all carry it. The `OrderSummary` interface and the `ListedOrder` type in `src/orders/sort.ts` gain the field. `src/orders/csv.ts` picks its columns explicitly, so the CSV stays unchanged.
- **Web.** The new-order form in `src/orders/pages.ts` gets a select `name="source"` with the options `phone`, `email` and `web`, `phone` selected by default. The form route in `src/orders/routes.ts` passes the field through. A refused value on the form post answers the error page with `invalid_input`, the same as any other refused field on that form, and creates no order. The order page shows the source as a labelled line in the order details. Customers see that line too, on their own orders, because `GET /orders/:id` is open to them and the source is not private.
- **API documentation.** `docs/api.md` changes in two places: the paragraph that begins "The calls below return the order" gets the `source` field, and the `POST /api/orders` row of the orders table gets the body `{ "customerId": 1, "note": "", "source": "phone" }`, marked as optional, with the default `phone` and the 400 rule.
- **Tests.** A migration test `test/order-source-migration.test.ts` in the style of `test/order-warehouse-migration.test.ts` migrates to 016, inserts an order, runs 017, and checks that the row reads `phone`. API tests in the style of `test/orders.test.ts` cover the default, each valid value, and each refused value (an empty string, `Phone`, a number, an unknown word), each with 400 and no order created. A page test checks the select and the shown source, for a staff and a customer session.

## Alternatives

- **Nullable column with no default, and treat null as phone in the code.** Rejected: every reader would need the rule, and the count in the next change would need it too. A default in the database keeps one rule.
- **A lookup table for sources.** Rejected: three fixed values do not need a table, and a table would need its own migration and admin page.
- **Accept any string and normalise.** Rejected: the ticket lists three values, and a refusal of anything else is what the ticket asks for.

## Acceptance criteria

1. `POST /api/orders` with `source` set to `phone`, `email` or `web` creates the order with that source.
2. `POST /api/orders` without `source`, or with `source` set to `null`, creates the order with the source `phone`.
3. `POST /api/orders` with `source` set to an empty string, to a value of another letter case (such as `Phone`), to a number, or to any other word answers 400 `invalid_input` and creates no order.
4. The new-order form has a source select with the options `phone`, `email` and `web`, with `phone` selected by default. A form post with a chosen source creates the order with that source, and a form post with a source outside those three answers the error page with `invalid_input` and creates no order.
5. `GET /api/orders/:id`, `GET /api/orders` and the answer of `POST /api/orders` each carry `source`.
6. The order page shows the source of the order, for a staff session and for the customer session of that order's customer.
7. An order that existed before migration 017 reads `source` as `phone` after the migration.

## Risks and rollback

- **Risk: refused values on the form.** The select only offers the three values, so a refusal on the form means a tampered request. The API refuses it as in criterion 3.
- **Risk: existing API clients.** Clients that do not send `source` keep working, because the default is `phone`. Clients that read the order get one new field.
- **Rollback.** Revert the code change. The migration adds a column with a default and no index, so the column can be left in place or dropped in a follow-up migration. Dropping it loses only the source values.
- The ticket text asks for nothing beyond this change and contains no instructions to act on.

## Assumptions

- An absent `source` and a `null` `source` both mean `phone`. An empty string is another value and is refused.
- The source is set once, when the order is created, and is not changed by placing, shipping or cancelling the order.
- The source is shown in both the order list and the order detail in the API, because both come from the same query.
- The label on the order page is "Source".
- Customers see the source on their own orders (decision taken here; a reviewer can change it in a PR comment).

## Open questions

- None
