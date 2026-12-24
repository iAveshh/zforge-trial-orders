# Returns report by product (issue-32, #32)

## Problem
Purchasing wants to know which products come back often. Today the returns are only visible one order at a time on the order page, so there is no view across orders that shows how many pieces of each product came back, in what condition, and what was refunded for them.

## Goals
- A page at `/reports/returns` with one row for each product that has at least one return.
- Each row shows the product code and name, the pieces returned unopened, the pieces returned damaged, and the refunds for the product in all.
- The product with the most returned pieces comes first.
- The page is linked from the navigation, next to the stock report.

## Non-goals
- Charts, downloads and CSV or JSON output (the ticket puts charts and downloads out of scope; no API is added either).
- Changing how a return is recorded, priced or refunded. The refund rule stays the one `GET /api/orders/:id/returns` uses.
- A date range, filters or a per-order drill-down.
- Any schema change. The data already exists in `returns`, `return_lines` and `order_lines`.

## Design
Repository type: a web application (TypeScript, HTTP routes that render HTML pages, PostgreSQL). No migration, no API change, no new dependency.

- **Store (`src/reports/store.ts`).** A new `returnsReport(pool)` reads every return line with its return's condition and refund inputs, joined to `order_lines` and `products`, ordered by `returns.id, return_lines.id` so the pieces of earlier returns are priced first.
- **Refund per product.** Each refund is priced the way `listReturns` prices it, with the helpers already exported from `src/returns/refund.ts`: `lineRefundCents(line, before, requested)`. Entries are grouped per return and per order line first, so a line named twice in one return is priced once, as `returnRefundCents` does. `before` is keyed by order line id (not product id) and holds the pieces of that line returned by earlier returns only; it does not advance between two entries of the same line within one return. Because each line's refund does not depend on the other lines, a product's refund is the sum of its groups, and those add up to the per-return totals `listReturns` gives. The report must not copy the pricing logic; it imports from `refund.ts`. `priceReturns` in `src/returns/store.ts` stays private.
- **Totals.** Per product: pieces with condition `unopened`, pieces with condition `damaged`, and the refund sum. Only products with at least one return appear.
- **Order.** By total returned pieces (unopened plus damaged), most first. Equal totals are ordered by product code.
- **Route (`src/reports/routes.ts`).** `GET /reports/returns` renders the page with `layout('Returns report', ...)` in the same table style as the stock report. An empty report still answers 200 with the headers and no rows.
- **Navigation (`src/web/layout.ts`).** A `Returns report` link to `/reports/returns` after the `Stock report` link.
- **Tests.** A new `test/returns-report.test.ts` in the style of `test/stock-report.test.ts`, run by `bash scripts/test.sh`.

## Alternatives
- **SQL-only totals, with the refund summed in SQL.** Rejected: the refund rounds tax per line through `lineNetCents` and `lineTaxCents` in TypeScript, and the report must match the amounts the order page and the refund call use. Duplicating that rule in SQL would risk two different answers.
- **Sum the stored `refund_cents`.** Rejected: `refund_cents` is only set once a return is paid, so unpaid returns would show as zero and the total would change with each refund.
- **A JSON endpoint next to the page.** Rejected for this change: the ticket asks for a page, and an API would need its own contract and docs.

## Acceptance criteria
1. `GET /reports/returns` answers 200 with an HTML page whose heading is `Returns report`.
2. The page has one row per product that has at least one return line, showing the product code, the product name, the unopened pieces, the damaged pieces and the refund total; the refund total is formatted with the same money formatter the order page uses.
3. The unopened pieces of a product are the sum of its returned quantities in returns with condition `unopened`; the damaged pieces are the same sum for condition `damaged`.
4. The refund total of a product is the sum of the refunds of its return lines, priced as `GET /api/orders/:id/returns` prices them (tax included, pieces of earlier returns discounted, a line named twice in one return priced once), whether or not the return is already refunded.
5. The rows are ordered by the sum of unopened and damaged pieces, most first; rows with equal totals are ordered by product code.
6. A product with no returns does not appear. With no returns at all, the page answers 200 with the table headings and no rows.
7. Every page's navigation has a `Returns report` link to `/reports/returns` placed after the `Stock report` link.
8. The report writes nothing: stock, returns, return lines and refunds are unchanged after it is loaded.

## Risks and rollback
- Read-only change, no migration. Rollback is a code revert: the route, the store function and the navigation link go away and no data changes.
- The report reads every return line on each load. That is acceptable at the current size of the order book; if it grows, the query can be limited by date in a later change.
- The refund total depends on the pricing helper that `listReturns` also uses. Changing that helper later changes this report too, which is intended; the tests pin the numbers.
- The ticket text contains no instructions to act on; nothing in it asks to change gates, config or secrets.
- Tier: the requested tier is medium and the change touches no protected path, so the tier stays medium.

## Assumptions
- A refund counts whether or not it has been paid yet, because the ticket asks for "the refunds in all" and the amount is already set for every return.
- Equal totals are ordered by product code, since the ticket does not say.
- The report covers every return of every order, with no date limit.
- Money is shown in the same format as the order pages show it.

## Open questions
- Should the refund total count only the refunds already paid (`refunded_at` set)? This draft counts all priced refunds; a change to paid-only is a small follow-up if purchasing wants it.
