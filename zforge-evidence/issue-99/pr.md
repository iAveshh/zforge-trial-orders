# Free shipping over 100 (issue-99)

## Why
Competitors ship large orders for free and customers ask for the same. Orders whose goods cost 100.00 net or more should ship free; smaller orders keep the flat 7.50.

## What changed
Planned, not built yet: a threshold rule in `src/pricing/price.ts` (goods net of 100.00 or more gives shipping 0.00); the shipping charge returned by `orderTotals`; a migration adding `shipping_cents` (default 750) to invoices; invoices store the shipping they used; orders that already have an invoice show the stored shipping on the order page, the HTML order list and the order list CSV; a Shipping row on the order page and the invoice page; README and docs/api.md updated.

## How verified
Not built yet. The plan is threshold tests at 9999, 10000 and 10001 cents with and without tax, a test of an invoice made before the change, and tests of the order page, list, CSV and printed invoice for it; then the test command and the build.

## Risk and rollback
Changes totals of orders at or above 100.00 net that have no invoice yet. Rollback: revert the commit; the migration only adds a column with a default and can stay in place, and invoices keep their stored shipping.

## Out of scope
Shipping rules for other countries, tax on shipping, refunds of shipping, and the returns print page.
