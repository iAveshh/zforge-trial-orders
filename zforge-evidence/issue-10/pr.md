# Sort the order list and show its total

## Why

The order list shows only the newest orders first and has no total. To see the orders of one customer, or the largest orders, a person had to read the whole list. The list also did not show what the customer pays for each order.

## What changed

- The order list has a Total column with the same total as the order page (net with shipping plus tax, from `orderTotals`).
- `/orders?sort=customer`, `/orders?sort=total` and `/orders?sort=date` sort the list. Without `sort`, or with an empty, unknown or repeated value, the list stays newest first.
- The Created, Customer and Total column titles are links to those sort URLs.
- The list route reads the query string, which `src/app.ts` already passed to every route before this change. The list loads the lines of its orders in one query and computes each total with `orderTotals`.
- The sort is a pure function in `src/orders/sort.ts`; only a whitelisted key reaches the page.
- `GET /api/orders` keeps its route entry in `src/orders/routes.ts`, which is not in the changed lines; the API route ignores the query string.

## How verified

- Tests: `bash scripts/test.sh` (typecheck and the vitest suite) and `npm run build` were run on the current tree in the verify stage; both finished with no failures. The workflow's recorded run is in `test-result.json` and `test-output.txt`; it ran before the merge of `main`, so it covers fewer test files than the current tree.
- Manual checks: the AI reviewer's end-to-end run (round 1, run by zforge's review step; its log is in `review-e2e.md`) started the app against a seeded database and checked the list with HTTP requests. It also took one screenshot, `review-e2e-1.png`, of `/orders?sort=total` showing the three header links.
- Not verified: the keyboard use of the sort links, the appearance of the page in other browsers, and AC8 (see below).

Acceptance criteria:

- AC1: test/orders.test.ts - shows in the Total column the total of the order page - passed
- AC2: test/orders.test.ts - sorts by customer name, ignoring case - passed
- AC3: test/orders.test.ts - sorts by total, highest first - passed
- AC4: test/orders.test.ts - sorts by date, newest first - passed
- AC5: test/orders.test.ts - lists newest first with no sort, an empty, an unknown or a repeated sort - passed
- AC6: test/orders.test.ts - lists newest first with no sort, an empty, an unknown or a repeated sort - passed
- AC7: test/orders.test.ts - shows the total column and a sort link for each column of the order list - passed
- AC8: test/orders.test.ts - keeps the API list as it was: the same fields, newest first. The test asserts the exact key set of every order, the newest-first order, and the `id`, `customerName`, `status`, `note` and `deliveryDate` values of the seeded orders. It does not compare the values of `customerId`, `createdAt` or `placedAt`, or the response bytes, because no pre-change response was recorded. - not verified
- AC9: test/sort.test.ts - sorts by customer name, ignoring case, with newest first on ties; sorts by total, highest first, with newest first on ties; sorts by date, newest first, with the higher id first on the same time - passed

## Risk and rollback

The list now loads the lines of every listed order, so a long list takes longer to load; the list has no paging, as before. The customer sort compares names with `toLowerCase`, so accented letters may not sort as a user expects. The change adds a query parameter and a column and needs no schema change. Reverting the commit restores the list.

## Out of scope

- Sorting in the API (`GET /api/orders` keeps its current order and shape).
- Paging, filtering and a reverse (descending or ascending) switch for the customer and date columns.
- Any change to how totals are computed.
- Sorting the order page or the invoice list.
- A locale-aware customer name sort.
