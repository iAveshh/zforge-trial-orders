# Heavy orders pay 15.00 shipping (issue-100)

## Why

The carrier charges the client 15.00 for a parcel over 30 kg, but every order pays the flat shipping of 7.50. The client loses money on each heavy order.

## What changed

Planned: orders whose goods weigh more than 30,000 g pay 15.00 shipping; 30 kg or less keeps 7.50. Invoiced orders show their invoice's own totals on the order page, in the list, in the CSV export and on the printed invoice. Invoices made before the change keep their stored totals, and their shipping is derived from the stored net. The order page and the invoice get a Shipping row. The README and `docs/api.md` describe the 30 kg rule.

## How verified

Not built yet. The plan is to test the boundary (30,000 g and 30,001 g) in `test/price.test.ts`, a heavy order that is not invoiced in the order page, list, CSV and invoice, and a heavy order invoiced before the change in the same four places plus the printed invoice.

## Risk and rollback

Heavy orders cost 7.50 more each. Rollback: revert the commit; the stored invoice rows are unaffected.

## Out of scope

More than one weight step; changes to tax, product prices, returns refunds or the invoice service; a per-order shipping column or migration.
