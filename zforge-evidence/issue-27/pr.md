# Returns: tables and rules

## Why

Goods that come back have no place in the database, and no rules say which returns are allowed or what they refund. The later parts of the returns feature (the HTTP API and pages, and paying money back) need both first.

## What changed

- A migration, `db/migrations/005_returns.sql`, adds the table `returns` (order, state `unopened` or `damaged`, creation time) and the table `return_lines` (return, order line, positive quantity), with an index on `return_lines.order_line_id`. It touches no existing table or data.
- `src/returns/rules.ts` holds the pure rules for a return: the order is shipped, the request is no earlier than shipping and at most 30 days after it (inclusive, UTC), every line belongs to the order, and each line's requested pieces (duplicate lines added together) plus the pieces already returned do not exceed the ordered quantity. It returns the list of violations; an empty list means the return is allowed.
- `src/returns/refund.ts` computes the refund of a return cumulatively per order line, using the existing `lineNetCents` and `lineTaxCents`, so the refunds of all returns of a line add up to its net amount plus tax. Shipping is never refunded, and the state does not change the amount. It throws when entries of one line disagree on price, tax rate or pieces returned before.
- New tests cover the migration, the rules and the refund.

## How verified

Tests run: `bash scripts/test.sh` (type check and the full test suite) and `npm run build`. Both passed in the workflow's run, with exit code 0. Manual checks: none. The review and the security review are in `review.md` and `security.md`.

Acceptance criteria:
- AC1: test/returns-migration.test.ts "creates the returns and return_lines tables" and "refuses a state other than unopened or damaged" - passed
- AC2: test/returns-migration.test.ts "refuses a return line with a quantity of zero" - passed
- AC3: test/returns-rules.test.ts "refuses an order that is not shipped, and accepts a shipped one (AC3)" - passed
- AC4: test/returns-rules.test.ts "accepts a request exactly 30 days after shipping and refuses 1 ms later (AC4)" - passed
- AC5: test/returns-rules.test.ts "refuses a request before shipping, and an order with no shipment (AC5)" - passed
- AC6: test/returns-rules.test.ts "refuses quantities that are not whole and above zero, and accepts 1 (AC6)" - passed
- AC7: test/returns-rules.test.ts "refuses more than the pieces left to return, and accepts exactly the pieces left (AC7)" - passed
- AC8: test/returns-rules.test.ts "adds up the same order line named twice before comparing (AC8)" - passed
- AC9: test/returns-rules.test.ts "refuses a line that belongs to another order (AC9)" - passed
- AC10: test/returns-rules.test.ts "gives the price and tax of each piece, rounded per line (AC10, AC11)" - passed
- AC11: test/returns-rules.test.ts "gives the price and tax of each piece, rounded per line (AC10, AC11)" (333 cents at 2000: 400 + 399 = 799) - passed
- AC12: test/returns-rules.test.ts "adds up exactly to the paid price and tax when a line comes back in parts (AC12)" - passed
- AC13: test/returns-rules.test.ts "gives the same refund whether the goods come back unopened or damaged (AC13)" - passed (the test passes a `state` field through a cast and shows only that the refund ignores it; the refund takes no state input, so the property holds by construction)
- AC14: test/returns-rules.test.ts "refunds the lines only, with no shipping, for a return of every piece (AC14)" - passed
- AC15: `bash scripts/test.sh` and `npm run build` - passed

Not verified: concurrent returns. The rules and the refund take the already-returned counts from the caller; the locking that keeps two returns from both seeing the same count is for the API part. The migration number 005 must be checked again at merge time, because another open part may take it first.

## Risk and rollback

Low runtime risk: the migration only adds two tables and an index, and no existing data is touched. Rollback is a follow-up migration that drops `return_lines` and `returns`; migrations are not edited after they run. The 30-day window is measured in UTC from `shipments.shipped_at`, so a customer in another time zone can see a difference of a few hours.

## Out of scope

The HTTP API and pages for returns, paying money back, credit notes, changes to invoices, changes to stock levels, shipments and order status when goods come back, and refunding shipping.
