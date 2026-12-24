# Agreed price on the invoice

## Why

Customers ask whether the invoice shows the price they agreed. Order lines priced from a customer's price list (issue-35) show no sign of it on the invoice, and their normal price is not kept.

## What changed

Planned: migration 010 adds `agreed_price` and `normal_price_cents` to `order_lines`, set when a line is added. The invoice service receives the two facts per line and the invoice page and the printable invoice show `Agreed price, normal price {amount}` in the product cell of agreed lines. The API and README docs name the new fields and the label. Lines added before migration 010 stay unmarked. Migration 009 belongs to #64, which must merge first.

## How verified

Not built yet. The plan: migration, order-line, invoice page, printable invoice and invoice-service tests, plus golden copies of the HTML of lines that are not agreed, taken before the change.

## Risk and rollback

Forward-only migration on `order_lines`; the new columns stay if the code is reverted. The migration must not run before #64 is merged. Lines added before migration 010 carry no normal price and are not labelled.

## Out of scope

Discounts on the whole order, changes to how prices are chosen, totals, tax, shipping, the order page, the order CSV export and the payment flow, and labelling of lines added before migration 010.
