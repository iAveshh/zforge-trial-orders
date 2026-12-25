# Show the order list in pages of 50

## Why

The order list at `/orders` grows each week and opens slowly, because every order is rendered on one page. The list should come in pages of 50, with links to the next and previous page, and a page that does not exist should show an empty list with a link back to the first page.

## What changed

- `/orders` shows at most 50 orders per page. The page is chosen with `?page=<n>`; no `page` means page 1.
- A new parser, `parsePage` in `src/orders/paging.ts`, accepts only a positive whole number as a page. Zero, signs, leading zeros, decimals, exponents, text, and a repeated `page` parameter are pages that do not exist.
- The route still loads all orders and their lines, sorts them as before, and then takes the slice for the page. Sorting before slicing keeps the same order across pages for every sort key, including the total, which is computed in memory.
- Below the table there is a Next link when a later page exists, a Previous link when the previous page exists, and a First page link only when the requested page does not exist.
- Next, Previous and First page links keep every other query parameter, such as `sort` and `status`, and change only `page`.
- The column sort links do not carry `page`, so a new sort starts on page 1. They keep the status filter.
- A customer's list is paged the same way and still holds only that customer's orders.
- The JSON API (`/api/orders`) and the CSV export (`/api/orders.csv`) still return all orders.

## How verified

Tests run: `bash scripts/test.sh` (type check and the full test suite) and `npm run build`. Both exit 0 on the branch, after one test was added for the status filter in the paging links.

- AC1: test/orders-paging.test.ts "shows 50 orders per page in the date order, the last page with 20" - passed
- AC2: test/orders-paging.test.ts "shows 50 orders per page in the date order, the last page with 20" - passed
- AC3: test/orders-paging.test.ts "pages the total sort and keeps the sort in its page links" - passed
- AC4: test/orders-paging.test.ts "shows 50 orders per page in the date order, the last page with 20" - passed
- AC5: test/orders-paging.test.ts "shows an empty table past the last page, with First page back to the start" - passed
- AC6: test/orders-paging.test.ts "shows an empty table for a page value that is not valid" - passed
- AC7: test/orders-page-links.test.ts "shows no First page link on page 1 with no orders" - passed
- AC8: test/orders-paging.test.ts "shows only the own orders of the customer, paged, with no First page link on page 2" - passed
- AC9: test/orders-paging.test.ts "lists all 120 orders in the API and in the CSV" - passed
- AC10: test/orders-paging.test.ts "keeps the page out of the header sort links" - passed

Manual checks: none in this run.

Not verified: the rendered page in a browser, and the sandbox deploy. Both belong to the later review and deploy stages.

## Risk and rollback

- The database still reads every order and every line on each request. This change limits only the rows rendered and sent. Reading less from the database needs paging in SQL and is a follow-up.
- If orders are added while someone browses, rows can move between pages, because the default list is newest first. This is normal for page-number paging and is accepted.
- Rollback: revert the change. No schema, data or configuration changes, so nothing needs to be restored.

## Out of scope

- Paging in SQL, and computing the total sort in the database.
- Changes to the JSON API and the CSV export.
- Changes to the order page, the order actions, the sort keys or the order totals.
- Any database schema change or new index.
