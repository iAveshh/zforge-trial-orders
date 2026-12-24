# Show the invoice number on the order page (issue-9)

## Why

The order page only said "Invoice", so staff opened the invoice each time a customer asked for its number on the phone. The number should be on the order page.

## What changed

Planned: `getOrder` also reads the invoice number, and the order JSON gains the additive field `invoiceNumber` (documented in `docs/api.md`). The order page shows the number in the invoice link (`Invoice INV-…`). An order without an invoice looks as today. The existing invoice link test is updated and new tests cover the invoiced and non-invoiced cases.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh` and `npm run build`, and to check the order page and order JSON tests for both an invoiced and a non-invoiced order.

## Risk and rollback

Medium tier, as the run. The change adds one additive API field and changes one page's link text, with no data changes. Rollback is a revert of the commit.

## Out of scope

The order list and the invoice page. Invoice numbering and the invoice service are not changed.
