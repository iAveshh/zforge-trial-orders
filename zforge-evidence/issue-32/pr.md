# Returns report by product

## Why

Purchasing wants to know which products come back often. Until now returns could only be seen one order at a time on the order page, so there was no view across orders of how many pieces of each product came back, in what condition, and what was refunded for them.

## What changed

- A new page at `/reports/returns` with one row for each product that has at least one returned line. Each row shows the product code and name, the pieces returned unopened, the pieces returned damaged, and the refund total for the product.
- The product with the most returned pieces (unopened plus damaged) comes first; equal totals are ordered by product code.
- The refund total uses the same pricing as `GET /api/orders/:id/returns`: tax included, pieces of earlier returns discounted, and a line named twice in one return priced once. The pricing helper is reused from the returns module, not copied. Refunds count whether or not the return is already paid.
- A `Returns report` link in the navigation, after `Stock report`.
- The report only reads data. No schema change, no migration, no API, no new dependency.

## How verified

- The full test suite (`bash scripts/test.sh`, including the type check) and the build (`npm run build`) passed.
- New tests in `test/returns-report.test.ts` cover the pricing rules, the ordering, the page and the navigation link, and check that loading the report changes no rows.
- Review: the diff was read against the base branch and checked against the spec. Security review: read by hand; no injection, secrets, dependency or authorization changes were found. The app has no authorization layer on any route, and the new page follows the stock report in that respect.
- Acceptance criteria:
- AC1: test/returns-report.test.ts "returns report page" "answers 200 with the title (AC1)" - passed
- AC2: test/returns-report.test.ts "returns report page" "lists the products with returns, most returned pieces first, and leaves out RR-C (AC1, AC2)" - passed
- AC3: test/returns-report.test.ts "returns report rows" "counts unopened and damaged pieces of a product separately, across returns" - passed
- AC4: test/returns-report.test.ts "returns report from the database" "gives the refunds of a product as the order returns answer them, before and after a refund (AC4)" - passed
- AC5: test/returns-report.test.ts "returns report rows" "puts a larger total first, then equal totals in code order" - passed
- AC6: test/returns-report.test.ts "returns report rows" "leaves out a product that has no returned lines" and "returns report page with no returns" "has the headers and no body rows" - passed
- AC7: test/returns-report.test.ts "returns report navigation link" "links to the report from the navigation after the Stock report link on every page (AC3)" - passed
- AC8: test/returns-report.test.ts "returns report from the database" "changes no return, product, stock or invoice rows when it is loaded (AC8)" - passed

Not verified:
- No manual check in a browser; the page was checked through the HTTP tests only.
- No timing check on a large order book: the report reads every return line on each load.
- Whether the refund total should count only paid refunds is an open question for purchasing (see the spec); the change counts all priced refunds.

## Risk and rollback

Read-only change with no migration. Rollback is a code revert of the route, the store function and the navigation link; no data changes. The refund total depends on the shared pricing helper, so a later change to that helper also changes this report; the tests pin the current numbers.

## Out of scope

- Charts, downloads, and CSV or JSON output.
- A date range, filters, or a per-order drill-down.
- Any change to how returns are recorded, priced or refunded.
- Counting only paid refunds (open question; a small follow-up if purchasing wants it).
