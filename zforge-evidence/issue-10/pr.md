# Sort the order list and show its total

## Why

The order list shows only the newest orders first and has no total. To see the orders of one customer, or the largest orders, a person had to read the whole list. The list also did not show what the customer pays for each order.

## What changed

- The order list has a Total column with the same total as the order page (net with shipping plus tax, from `orderTotals`).
- `/orders?sort=customer`, `/orders?sort=total` and `/orders?sort=date` sort the list. Without `sort`, or with an empty, unknown or repeated value, the list stays newest first.
- The Created, Customer and Total column titles are links to those sort URLs.
- The query string reaches the route handlers. The list loads the lines of its orders in one query and computes each total with `orderTotals`.
- The sort is a pure function in `src/orders/sort.ts`; only a whitelisted key reaches the page.
- The `GET /api/orders` handler (`src/orders/routes.ts`, its own route entry) is not in the changed lines. `src/app.ts` now passes the query string to every route; the API route ignores it.

## How verified

Tests run: `bash scripts/test.sh` passed: typecheck; 14 test files and 139 tests (vitest); the invoice-service tests (20 passed). `npm run build` passed. Both are recorded in `test-result.json` and `test-output.txt`.

- AC1: test/orders.test.ts - shows in the Total column the total of the order page - passed
- AC2: test/orders.test.ts - sorts by customer name, ignoring case - passed
- AC3: test/orders.test.ts - sorts by total, highest first - passed
- AC4: test/orders.test.ts - sorts by date, newest first - passed
- AC5: test/orders.test.ts - lists newest first with no sort, an empty, an unknown or a repeated sort - passed
- AC6: test/orders.test.ts - lists newest first with no sort, an empty, an unknown or a repeated sort - passed
- AC7: test/orders.test.ts - shows the total column and a sort link for each column of the order list - passed
- AC8: test/orders.test.ts - keeps the API list as it was (checks the field set and the newest-first order only; no pre-change response was recorded, so it is not compared byte for byte; the `GET /api/orders` handler is unchanged in the diff by inspection) - not verified
- AC9: test/sort.test.ts - sorts by customer name, ignoring case, with newest first on ties; sorts by total, highest first, with newest first on ties; sorts by date, newest first, with the higher id first on the same time - passed

Manual checks: none. No screenshots were taken. The three sort links were not tested with a keyboard or in a browser.

Not verified: the appearance of the page in a browser, the keyboard use of the sort links, and AC8 (the API response shape against the pre-change response; the test checks only the field set and the order).

## Risk and rollback

The list now loads the lines of every listed order, so a long list takes longer to load; the list has no paging, as before. The customer sort compares names with `toLowerCase`, so accented letters may not sort as a user expects. The change adds a query parameter and a column and needs no schema change. Reverting the commit restores the list.

## Out of scope

- Sorting in the API (`GET /api/orders` keeps its current order and shape).
- Paging, filtering and a reverse (descending or ascending) switch for the customer and date columns.
- Any change to how totals are computed.
- Sorting the order page or the invoice list.
- A locale-aware customer name sort.
