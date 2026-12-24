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

Tests run: `bash scripts/test.sh` passed on the current tree: typecheck; 14 test files and 139 tests (vitest). `npm run build` passed on the current tree. The workflow's recorded run is in `test-result.json` and `test-output.txt`.

- AC1: test/orders.test.ts - shows in the Total column the total of the order page - passed
- AC2: test/orders.test.ts - sorts by customer name, ignoring case - passed
- AC3: test/orders.test.ts - sorts by total, highest first - passed
- AC4: test/orders.test.ts - sorts by date, newest first - passed
- AC5: test/orders.test.ts - lists newest first with no sort, an empty, an unknown or a repeated sort - passed
- AC6: test/orders.test.ts - lists newest first with no sort, an empty, an unknown or a repeated sort - passed
- AC7: test/orders.test.ts - shows the total column and a sort link for each column of the order list - passed
- AC8: test/orders.test.ts - keeps the API list as it was: the same fields, newest first (it also checks `id`, `customerName`, `status`, `note` and `deliveryDate` of the three seeded orders, not `customerId`, `createdAt` or `placedAt`; no pre-change response was recorded, so the response is not compared byte for byte; the `GET /api/orders` handler is unchanged in the diff by inspection) - not verified
- AC9: test/sort.test.ts - sorts by customer name, ignoring case, with newest first on ties; sorts by total, highest first, with newest first on ties; sorts by date, newest first, with the higher id first on the same time - passed

Manual checks: the AI reviewer's end-to-end run (round 1, run by zforge's review step, not by this verify stage; its log is in `review-e2e.md`) started the app against a seeded database of three draft orders and checked the list with HTTP requests: criteria 1 to 7 passed; criterion 8 passed by shape only, with no pre-change response to compare; criterion 9 (equal sort values) was covered by the unit tests only. It also took one screenshot, `review-e2e-1.png`, of `/orders?sort=total` showing the three header links.

Not verified: the keyboard use of the sort links, the appearance of the page in other browsers, and AC8 (the API response against the pre-change response; the test checks the field set, the order and the values of `id`, `customerName`, `status`, `note` and `deliveryDate` of the seeded orders, not `customerId`, `createdAt` or `placedAt`, and not the bytes).

## Risk and rollback

The list now loads the lines of every listed order, so a long list takes longer to load; the list has no paging, as before. The customer sort compares names with `toLowerCase`, so accented letters may not sort as a user expects. The change adds a query parameter and a column and needs no schema change. Reverting the commit restores the list.

## Out of scope

- Sorting in the API (`GET /api/orders` keeps its current order and shape).
- Paging, filtering and a reverse (descending or ascending) switch for the customer and date columns.
- Any change to how totals are computed.
- Sorting the order page or the invoice list.
- A locale-aware customer name sort.
