# Returns: tables and rules

## Why

Goods that come back have no place in the database, and no rules say which returns are allowed or what they refund. The other parts of the returns feature (HTTP API, pages, paying money back) need both to exist first.

## What changed

- Migration `db/migrations/005_returns.sql` adds two new tables, `returns` (order, state `unopened` or `damaged`, creation time) and `return_lines` (return, order line, quantity above zero), with an index on `return_lines.order_line_id`. It touches no existing table or data.
- `src/returns/rules.ts`: pure rules, with no database access and no clock. A return is refused when the order is not `shipped`, when there is no shipment or the request is outside the 30-day window (inclusive, UTC), when a requested quantity is not a whole number above zero, when a line belongs to another order, or when requested plus already returned pieces exceed the ordered quantity. A line named twice in one return is added up first. Invalid dates are refused.
- `src/returns/refund.ts`: pure refund. For each order line the refund is the net price plus tax of all pieces returned so far minus the same for the earlier pieces, so the refunds of all returns of a line add up exactly to what was paid for it. Shipping is never refunded. The state does not change the amount.

Nothing calls these functions yet: the HTTP API and the pages are other parts of the feature.

## How verified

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
- AC11: test/returns-rules.test.ts "gives the price and tax of each piece, rounded per line (AC10, AC11)" (400 + 399 = 799) - passed
- AC12: test/returns-rules.test.ts "adds up exactly to the paid price and tax when a line comes back in parts (AC12)" - passed
- AC13: test/returns-rules.test.ts "gives the same refund whether the goods come back unopened or damaged (AC13)" - passed (see not verified)
- AC14: test/returns-rules.test.ts "refunds the lines only, with no shipping, for a return of every piece (AC14)" - passed
- AC15: `bash scripts/test.sh` and `npm run build` (workflow run) - passed
- Extra (not an AC): test/returns-rules.test.ts "refuses a return whose request or shipping time is not a valid date" - passed; `bash scripts/test.sh` and `npm run build` re-run on the final commit - passed

Manual checks: the security review and the code review were read by hand against the diff (zforge-evidence/issue-27/review.md and security.md).

Not verified:
- AC13 checks only that the refund function ignores a `state` field. The real difference between unopened and damaged returns belongs to the API part, which is not in this change.
- The rules are not yet called by any route, so the behaviour under concurrent returns is not tested here. The API part must read the returned counts in the same transaction that writes the return.
- The migration number 005 was the next free one when this was written. It must be checked again at merge time.

## Risk and rollback

- Risk: the migration runs on the shared database. It only creates two new tables and an index, so existing orders and invoices are not touched.
- Rollback: a follow-up migration drops `return_lines` and then `returns`. Migrations are not edited after they run.
- Risk: the 30-day window is measured in UTC from `shipments.shipped_at`, so a customer in another time zone may see a few hours' difference at the edge.
- Risk: the rules trust the caller for the already-returned counts. Without the locking in the API part, two concurrent returns could exceed the shipped quantity or be refunded from the same base.

## Out of scope

- The HTTP API and the pages for returns.
- Paying money back, credit notes and changes to invoices.
- Changes to the order status, stock levels or shipments when goods come back.
- Any change to existing tables, columns or migrations 001 to 004.
- Refunding shipping, in any case.
