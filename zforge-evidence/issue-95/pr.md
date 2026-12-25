# Show how many orders are in each status

## Why

At the morning meeting somebody counts the orders in the order list by hand. The order list now shows the count of orders in each status above the table, so nobody has to count the rows.

## What changed

- The order list at `/orders` shows one line above the table, after the "New order" and "Download CSV" links and the status filter links, in the form `3 draft, 5 placed, 2 shipped, 1 cancelled`. A status with no orders shows 0, and an empty list shows `0 draft, 0 placed, 0 shipped, 0 cancelled`.
- The counts are computed from the same list of orders the page already loads for the viewer, before the status filter, the sort and the paging, so the counts do not change with the sort order or the page.
- A customer sees the counts of their own orders only.
- The counting function `countByStatus` is a pure function next to the status list. It has no database access.

No schema, route or dependency changed. The overview page, the CSV export and the JSON API are unchanged.

## How verified

- `bash scripts/test.sh` (type check and all tests): passed on the current branch (98 test files, 1405 tests).
- `npm run build`: passed.
- New tests in `test/orders-status-counts.test.ts` cover the function and the page: the line text and its place above the table, the same line for each sort, zero counts, the empty list, and the counts for staff and for two customers.
- Manual checks: none. The page was not opened in a browser.
- Not verified: how the line looks in a browser; the overview page is out of scope and was not checked.

- AC1: `test/orders-status-counts.test.ts` "is a line directly above the table, after the link paragraph (AC1)" - passed
- AC2: `test/orders-status-counts.test.ts` "counts all orders for staff, and the four numbers sum to the orders listed (AC2, AC5)" and "counts only the orders of the customer, for the first customer (AC2, AC5, AC6)" and "counts only the orders of the customer, for the second customer (AC2, AC5, AC6)" - passed
- AC3: `test/orders-status-counts.test.ts` "shows the same line for every sort (AC3)" - passed
- AC4: `test/orders-status-counts.test.ts` "shows 0 for a status with no orders (AC4)" and "shows zero for every status (AC4)" - passed
- AC5: `test/orders-status-counts.test.ts` "counts all orders for staff, and the four numbers sum to the orders listed (AC2, AC5)" - passed
- AC6: `test/orders-status-counts.test.ts` "counts only the orders of the customer, for the first customer (AC2, AC5, AC6)" and "counts only the orders of the customer, for the second customer (AC2, AC5, AC6)" - passed
- AC7: `test/orders-status-counts.test.ts` (new file) and the full suite, which includes `test/orders-csv.test.ts`, `test/sort.test.ts`, `test/status.test.ts`, `test/access-customer.test.ts` and `test/customer-page.test.ts` - passed

## Risk and rollback

Low risk. The change adds one line of text to the order list page and one pure function. A customer can only see counts of their own orders, which the tests check. Rollback is a revert of the change. No data or schema changes, so there is no migration to undo.

## Out of scope

- The overview page (`src/web/overview.ts`), as the ticket says.
- Filters, new statuses, and any change to how orders are stored or how statuses change.
- The CSV export and the JSON API.
