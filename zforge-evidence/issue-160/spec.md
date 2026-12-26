# Round prices for display (issue-160, #160)

## Problem
Long prices make the products page (`/products`) hard to read.

## Goals
- On the products page, prices of 100.00 and more are shown without cents.

## Non-goals
- Other pages (price lists, orders, invoices, returns, reports) and the CSV download.
- Any change to stored prices, the API, totals or how money is calculated.
- Changing how tax rates or other columns are shown, or adding thousands separators or a currency sign.

## Design
Web application only; no database migration, API change or new dependency.

- Add a small display function that takes a price in whole cents. For 10000 cents or more it returns the price in whole units, rounded half up, using integer arithmetic (`Math.floor((cents + 50) / 100)`). Below 10000 it returns the same text as `formatCents`.
- The threshold applies to the exact price, before rounding: 99.99 stays `99.99`, and 100.00 shows as `100`.
- Use it only for the Price column of the products page (`src/products/routes.ts`), which includes search results on that page.
- Leave `formatCents` itself unchanged, because other pages and the CSV download use it.
- The Tax column of the same table keeps `formatCents`: it formats the tax rate with the same function, and a rate of 100.00% would otherwise meet the threshold.

## Alternatives
- Change `formatCents`: rejected, it would also change orders, invoices, price lists, reports and the CSV download.
- Round in the browser with a script: rejected, the page is rendered on the server and needs no script for this.
- Keep the exact price available on hover: rejected, not asked for; the exact price stays available in the API.

## Acceptance criteria
1. On the products page a price of 100.00 or more is shown in whole units, rounded half up: 1234.50 shows as `1235`, 1234.49 as `1234`, and 100.00 as `100`.
2. On the products page a price below 100.00 still shows its cents: 99.99 shows as `99.99` and 0.29 as `0.29`.
3. For a product priced 1234.50, `GET /api/products` returns `priceCents` 123450.
4. An order line and an invoice line for that product, with no agreed price, show `1234.50`, and their totals are calculated from the exact price.

## Risks and rollback
- The products page no longer shows the exact price of an item at 100.00 or more, so someone reading it may quote a rounded price that differs from the order or invoice by up to 0.50.
- After adding a product through the form, the user returns to the products page, so the cents just typed for a price of 100.00 or more cannot be checked there.
- A rounding helper used in the wrong place could change money shown elsewhere; it is used in the one column only.
- Rollback: revert the pull request. No data changes.

## Assumptions
- "Products page" means `/products` only, including its search results. The price list pages also show product prices and stay as they are.
- "Without cents" means no decimal point at all (`1235`, not `1235.00`).

## Open questions
None
