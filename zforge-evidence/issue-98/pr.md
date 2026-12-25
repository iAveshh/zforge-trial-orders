# Save where an order came from

## Why

The shop does not know how many orders come by phone, by e-mail or through the web. Each order now carries a source, so that this can be counted later. The count itself is a later change.

## What changed

- A migration adds `orders.source`, with the values `phone`, `email` or `web` and the default `phone`, so existing orders read `phone`. The file is `db/migrations/020_order_source.sql`: the spec named it 017, but migration 017 is already taken by the discount-code column, so it was renumbered.
- `POST /api/orders` accepts `source`. When it is left out or `null`, the source is `phone`. Any other value, including an empty string, a value of another letter case, a number or a boolean, is refused with 400 `invalid_input`, and no order is created.
- The new-order form has a source select with `phone` selected by default. A source outside the three values gets the error page, and no order is created.
- The order list and the order detail carry `source`, and so do the answers of the create and add-line calls.
- The order page shows the source as a labelled line. Staff see it, and so does the customer of that order. Other customers are refused as before.
- `docs/api.md` documents the field, its default and the 400 rule.

## How verified

- Automated tests: `bash scripts/test.sh` (type check and the whole test suite) and `npm run build` both passed on this branch.
- New tests: the API default, each valid value and each refused value (`test/orders.test.ts`, "order source"); the form select, the form post and the error page (`test/order-page-source.test.ts`); the order page for staff and the owning customer (`test/order-page-source.test.ts`); the migration of an existing order (`test/order-source-migration.test.ts`).
- Acceptance criteria:
- AC1: `test/orders.test.ts`, "keeps the source %s that the API call names" - passed
- AC2: `test/orders.test.ts`, "is phone when the API call leaves it out or sends null" - passed
- AC3: `test/orders.test.ts`, "refuses %s as a source, with 400 and no order" - passed
- AC4: `test/order-page-source.test.ts`, "offers phone, email and web in the new-order form, with phone selected", "creates an order with the source that the form names" and "answers the error page and creates no order for a form source that is not offered" - passed
- AC5: `test/orders.test.ts`, "is phone when the API call leaves it out or sends null" (the create answer) and "carries the source on the answer of the add-line call and in the list" (the add-line answer and the list) - not verified
- AC6: `test/order-page-source.test.ts`, "shows the source to staff and to the customer of the order, and refuses another customer as before" - passed
- AC7: `test/order-source-migration.test.ts`, "gives an existing order the source phone, and refuses any other spelling" - passed
- Not verified: no manual check in a browser; `GET /api/orders/:id` reads the source through the shared query, but no test asserts the field on that call (AC5).

## Risk and rollback

The change adds one column with a default and one new input to order creation. Clients that do not send `source` keep working, and clients that read orders get one new field. The migration is numbered 020 rather than the 017 in the spec; a reviewer should accept that renumbering. Rollback: revert the code. The column can stay in place, or be dropped in a later migration; dropping it loses only the source values.

## Out of scope

- A report or count of orders by source.
- Changing the source of an order after it is created.
- Any change to the CSV export of orders.
- Any change to prices, stock, invoices or returns.
