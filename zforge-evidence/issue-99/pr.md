# Free shipping on goods of 100.00 or more

## Why

Customers ask for free shipping on large orders, as competitors offer it. Today every order pays a flat 7.50 shipping charge, whatever the goods cost.

## What changed

- Goods of 100.00 net or more (the sum of the line amounts, before tax and shipping) ship free: shipping 0.00. Below that, shipping stays 7.50. The threshold is inclusive and lives in one place: `FREE_SHIPPING_FROM_CENTS` in `src/pricing/price.ts`, with the rule in `src/pricing/totals.ts`.
- Orders without an invoice follow the rule: drafts, placed and shipped orders, on the order page, in the HTML order list (including its sort by total) and in the order list CSV.
- Invoices store the shipping they were made with, in a new column `shipping_cents`. The migration is `db/migrations/018_invoice_shipping.sql` with default 750; the spec names 017, but 017 is taken by the discount code migration. An invoiced order shows its stored shipping on the order page, in the HTML list and in the CSV, so its total equals the invoice total. Invoices made before this change keep 7.50.
- The order page and the invoice page show a Shipping row (0.00 or 7.50). The printable invoice takes the stored shipping, so old invoices still match their saved totals.
- The invoice API gains `shippingCents`. `README.md` and `docs/api.md` describe the rule, the threshold and the stored shipping.

Payments are unchanged: a payment charges the invoice total.

## How verified

- AC1: test/totals.test.ts "free shipping from 100.00 net" (boundary cases at 9999, 10000 and 10001 cents), and test/free-shipping.test.ts "shows the shipping of the rule, and the list and the CSV show the same total as the order page" - passed
- AC2: test/totals.test.ts "free shipping from 100.00 net" (9999 cents, shipping 750), and test/invoices.test.ts "stores 7.50 shipping for goods of 99.99 net" - passed
- AC3: test/free-shipping.test.ts "drops the shipping and the total by 7.50 when the goods reach 100.00 net, and restores them when a line goes" - passed
- AC4: test/free-shipping.test.ts "shows the shipping of the rule, and the list and the CSV show the same total as the order page" - passed
- AC5: test/invoices.test.ts "shows a Shipping row of 0.00 on a free-shipping invoice, and 7.50 on the others", and "prints an invoice with stored shipping of 7.50 for goods of 100.00 or more, without a totals mismatch" - passed
- AC6: test/invoices.test.ts "prints an invoice with stored shipping of 7.50 for goods of 100.00 or more, without a totals mismatch", and test/invoice-shipping-migration.test.ts "stores 750 for an invoice made before the column existed, and the column is then read back" - passed
- AC7: test/invoices.test.ts "stores no shipping for goods of 100.00 net, and the total is the goods plus tax" - passed
- AC8: test/invoices.test.ts "charges the invoice total of a free-shipping invoice, with no 7.50 added" - passed
- AC9: test/totals.test.ts "free shipping from 100.00 net" (shipping carries no tax); the returns code is not in the change - passed
- AC10: test/docs.test.ts "states the free shipping rule of 100.00 net in the README, and no longer the flat 7.50" and "shows the camelCase shippingCents of an invoice in the API document, consistent with its totals" - passed
- AC11: test/free-shipping.test.ts "shows the 7.50 saved with the invoice everywhere, whatever the rule says now" and "sorts the invoiced order by the 7.50 saved with its invoice, not by the rule" - passed

Run: `bash scripts/test.sh` (type check, the TypeScript and Python test suites) and `npm run build`: both exit 0 in the recorded run.

Manual checks: the diff was read against the spec, and the review and the security review are in the evidence folder.

Not verified: a browser check of the printed invoice layout; the returns print page was not touched and was not re-run by hand.

## Risk and rollback

The totals of every order at or above 100.00 net without an invoice change, including drafts. Invoices made before this change keep their stored shipping (default 750). Rollback: revert the commit. The migration only adds a column with a default, so it can stay after a revert.

## Out of scope

Shipping rules for other countries, tax on shipping, returns and refunds, delivery dates and stock.
