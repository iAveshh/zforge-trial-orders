# Free shipping over 100 (issue-99)

## Why

Customers ask for free shipping on large orders, as competitors offer it. Orders whose goods cost 100.00 net or more should ship free; smaller orders keep the flat 7.50.

## What changed

Planned, not built yet: the shipping charge becomes 0.00 when the goods net is 100.00 or more and 7.50 otherwise, in the one pricing module. The order page shows a Shipping row, the invoice pages show the stored shipping, and a new migration stores the shipping charge on each invoice (existing invoices keep 7.50). README and API docs are updated.

## How verified

Not built yet. The plan is to test the threshold at 9999, 10000 and 10001 cents, the stored shipping of old and new invoices, the printable invoice check, and the order CSV total, with `bash scripts/test.sh`.

## Risk and rollback

Changes totals of orders at or above 100.00 net. Rollback is a revert of the commit; the migration only adds a column with a default of 750 and can stay in place.

## Out of scope

Shipping for other countries, tax on shipping, and any change to refunds or the returns print page.
