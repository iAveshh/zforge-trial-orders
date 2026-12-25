# Mark overdue orders in the order list

## Why

Placed orders whose delivery date has passed look the same as on-time orders in the order list, so late orders are easy to miss. The order list now marks them with the word `Overdue`.

## What changed

- The order list (staff and customer views) shows the word `Overdue` after the status of a placed order whose delivery date is before today (UTC), for example `placed Overdue`.
- Drafts, shipped orders and cancelled orders are never marked, whatever their dates. A delivery date equal to today is not overdue.
- The decision is a small exported helper, `isOverdue`, in `src/orders/pages.ts`. `ordersPage` takes an optional `today` argument (a YYYY-MM-DD string) that defaults to the UTC date of the render; the route in `src/orders/routes.ts` does not pass it, so the default is used.
- No schema change, no migration, no new route. The mark is computed when the list is rendered.

## How verified

Tests run: `bash scripts/test.sh` (type check, then the full test suite) and `npm run build`. Both passed.

- AC1: test/order-overdue.test.ts, "marks a placed order whose delivery date is in the past" - passed
- AC2: test/order-overdue.test.ts, "does not mark a placed order whose delivery date is in the future" and "is not overdue on the delivery date itself" - passed
- AC3: test/order-overdue.test.ts, "does not mark a draft, even with a past delivery date" - passed
- AC4: test/order-overdue.test.ts, "does not mark a shipped order, even with a past delivery date" - passed
- AC5: test/order-overdue.test.ts, "does not mark a cancelled order, even with a past delivery date" - passed
- AC6: test/order-overdue.test.ts, "shows the mark to a customer on its own list, and the staff row for the same order matches" - passed
- AC7: test/order-overdue.test.ts, "keeps the mark out of the order page, the customer-detail table and the CSV" - passed
- AC8: `bash scripts/test.sh` and `npm run build`, existing order list, order page and CSV tests included - passed

Manual checks: none. Not verified: the mark at the UTC day boundary as seen from other time zones (the spec accepts UTC).

## Risk and rollback

Low risk: one rendering change in one table cell, with an optional date argument that defaults to the render date. No data is written. Rollback is reverting the change; no data needs restoring.

## Out of scope

E-mails to customers or staff about late orders, changes to the order page, the orders CSV export, the customer-detail orders table, sorting and filtering, and a stored overdue flag in the database.
