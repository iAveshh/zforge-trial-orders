# Show the order list in pages of 50

## Why

The order list at `/orders` gets longer each week and opens slowly, because every order and its lines are rendered on one page.

## What changed

- The `/orders` list shows at most 50 orders per page. The page is chosen with the `page` query parameter (`/orders?page=2` shows orders 51 to 100 in the same sort order).
- Below the table there are Next and Previous links, each shown only where that page exists. Each link keeps the other query parameters, such as `sort`.
- A page that does not exist (past the last page, or a `page` value that is not a positive whole number) shows an empty table and a First page link to `/orders`.
- The customer's list is paged the same way and still holds only that customer's orders.
- The rows are sorted over the whole list before the page is taken, so page 2 continues page 1 under every sort key, including total.
- The sort links in the table header do not carry a page, so a new sort starts at page 1.

The JSON API, the CSV export, the order page and the database schema are unchanged. The database still reads every order on each request; only the rows rendered and sent are paged.

## How verified

Ran `bash scripts/test.sh && npm run build`: typecheck, the full test suite (87 files, 1327 tests) and the build all passed.

Acceptance criteria:
- AC1: test/orders-paging.test.ts "shows 50 orders per page in the date order, the last page with 20" - passed
- AC2: test/orders-paging.test.ts "shows 50 orders per page in the date order, the last page with 20" - passed
- AC3: test/orders-paging.test.ts "pages the total sort and keeps the sort in its page links" - passed
- AC4: test/orders-page-links.test.ts "links Next and Previous from the middle page, keeping the other parameters", "links Next from the first page with no Previous link", "links Previous from the last page with no Next link" - passed
- AC5: test/orders-page-links.test.ts "shows an empty table past the last page, with Previous to the last page and First page"; test/orders-paging.test.ts "shows an empty table past the last page, with First page back to the start" - passed
- AC6: test/orders-page-links.test.ts "shows an empty table for an invalid page, with First page keeping the other parameters"; test/orders-paging.test.ts "shows an empty table for a page value that is not valid"; test/paging.test.ts "refuses a page that is <zero, minus one, a leading zero, a plus sign, a decimal, an exponent, text, empty, repeated, above the safe integer range>" - passed
- AC7: test/orders-page-links.test.ts "shows no First page link on page 1 with no orders" - passed
- AC8: test/orders-paging.test.ts "shows only the own orders of the customer, paged, with no First page link on page 2" - passed
- AC9: test/orders-paging.test.ts "lists all 120 orders in the API and in the CSV" - passed
- AC10: test/orders-page-links.test.ts "keeps the page out of the header sort links"; test/orders-paging.test.ts "keeps the page out of the header sort links" - passed

Manual checks: none beyond the tests above.

Not verified: the browser rendering of the page in a live server; the behaviour when orders are added while a user browses (accepted in the spec as normal offset paging).

## Risk and rollback

The database still reads all orders and lines on each request; the change limits rendering and transfer only. Paging in SQL is a follow-up. No schema or data change. Rollback: revert the commit.

## Out of scope

Paging in SQL with the total sort computed in the database; cursor paging; client-side paging; any change to the JSON API, the CSV export, the order page, the order actions or the sort keys.
