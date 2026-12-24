# Agreed price on the invoice (issue-38)

## Why

Customers ask whether the invoice shows their agreed price. Lines priced from a customer's price list have no marker and no record of the normal price on the invoice.

## What changed

Planned: store on each order line whether its price came from the customer's price list and the product's normal price at that time (migration 009). The invoice page, the printable invoice and the invoice-service request show `Agreed price, normal price` and the amount on agreed lines only. Totals and lines that are not agreed are unchanged.

## How verified

Not built yet. Verification will run the test suite, compare the invoice pages and printable invoices of orders with lines from before the migration against golden copies taken before the change, and check that totals are unchanged.

## Risk and rollback

The migration adds a column with a constant default and a CHECK added as NOT VALID, without rewriting rows. The invoice-service request gains two optional fields. Rollback: revert the code; the new columns stay in place, unused.

## Out of scope

Discounts on the whole order, changes to how prices are chosen, and changes to totals or tax.
