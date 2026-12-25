# Show the order list in pages of 50

## Why

The order list at `/orders` grows each week and opens slowly, because every order is rendered on one page. The list now comes in pages of 50 orders, so the page grows with the page size, not with the number of orders.

## What changed

- `/orders` shows at most 50 orders. The page is chosen with `?page=N`; `/orders?page=2` shows orders 51 to 100 in the same sort order. The list is sorted first and then sliced, so every sort key (date, customer, total) pages consistently.
- Below the table there are Next and Previous links, each only where that page exists. Each link keeps the other query parameters and changes only `page`. When the page is past the last page or is not a valid page value, the table is empty and a First page link to `/orders` is shown.
- The customer view is paged the same way and holds only that customer's orders.
- The sort links in the table header carry no `page`, so a new sort starts at page 1.
- New code in `src/orders/paging.ts` (page parsing, last page, slice); `src/orders/pages.ts` renders the links; `src/orders/routes.ts` applies the paging.
- The JSON API (`/api/orders`) and the CSV export (`/api/orders.csv`) still return all orders.
- Review fixes made in this change: the page-link test helper now has the fields that the City, Lines and discount code columns added, so the typecheck passes; one existing assertion in `test/orders.test.ts` compares the page with the first 50 orders of the API, because the page is now capped at 50. That edit is in `test/orders.test.ts`, which is outside the list of files the workflow recorded for this change.

## How verified

Ran `bash scripts/test.sh` (typecheck and the full test suite): passed. Ran `npm run build`: passed.

- AC1: test/orders-paging.test.ts, "shows 50 orders per page in the date order, the last page with 20" - passed
- AC2: test/orders-paging.test.ts, "shows 50 orders per page in the date order, the last page with 20" (page 2 and page 3 of 120 orders) - passed
- AC3: test/orders-paging.test.ts, "pages the total sort and keeps the sort in its page links" - passed
- AC4: test/orders-paging.test.ts, "shows 50 orders per page in the date order, the last page with 20" (Next and Previous, no Next on the last page); test/orders-page-links.test.ts, "links Next and Previous from the middle page, keeping the other parameters" - passed
- AC5: test/orders-paging.test.ts, "shows an empty table past the last page, with First page back to the start" - passed
- AC6: test/orders-paging.test.ts, "shows an empty table for a page value that is not valid"; test/paging.test.ts, "refuses a page that is ..." (each invalid form) - passed
- AC7: test/orders-page-links.test.ts, "shows no First page link on page 1 with no orders" - passed
- AC8: test/orders-paging.test.ts, "order list paging for a customer" - passed
- AC9: test/orders-paging.test.ts, "lists all 120 orders in the API and in the CSV" - passed
- AC10: test/orders-paging.test.ts, "keeps the page out of the header sort links"; test/orders-page-links.test.ts, "keeps the page out of the header sort links" - passed

Manual checks: none in a browser. Not verified: rendering in a real browser; the behaviour when orders are added while a user is paging (accepted in the spec as normal offset paging).

## Risk and rollback

- The database still reads every order and its lines on each request. Only the rows rendered and sent are limited to 50 per page. Paging in SQL is a follow-up, accepted by the requester.
- Rows can move between pages when orders are added while a user is browsing; the list is sorted newest first. This is normal for offset paging and is not fixed here.
- A broken `page` value shows an empty page rather than an error, as the spec states.
- Rollback: revert the pull request. No schema, data or configuration changes.

## Out of scope

- The JSON API and the CSV export, which keep returning all orders.
- Paging in SQL and a `total` sort computed in the database.
- Any change to the order page, the order actions, the sort keys or the totals.
- Any database schema change or new index.
