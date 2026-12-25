# Free shipping on goods of 100.00 or more

## Why

Competitors ship large orders for free and customers ask for the same. Until now every order paid a flat shipping charge of 7.50. An order whose goods cost 100.00 net or more now ships free. Orders below that keep 7.50. Invoices already made keep the shipping they were saved with.

## What changed

- Pricing: the threshold (100.00 net, inclusive) is one constant in `src/pricing/price.ts`. `src/pricing/totals.ts` works out the goods net (the lines only, before tax and shipping), the shipping, the tax and the total of an order in one place. Shipping carries no tax.
- Heavy orders: the existing heavy rate is unchanged. Goods over 30,000 g still pay 15.00, also at 100.00 or more (see Risk and rollback).
- Invoices: migration `018_invoice_shipping.sql` adds `shipping_cents` to invoices. It defaults to 750, and each existing invoice gets its own shipping (its stored net less the goods of its lines). New invoices store the shipping they used. The invoice API returns `shipping_cents`, and the printable invoice uses the stored value. The migration is 018 rather than the 017 the spec names, because 017 is already taken by the discount code migration.
- Pages: the order page, the invoice page and the printable invoice show a Shipping row with 0.00, 7.50 or 15.00.
- Order list: the HTML list (including its sort by total) and the order list CSV show an invoiced order's stored shipping, so their totals equal the invoice totals. Orders without an invoice follow the rule.
- Docs: `README.md` and `docs/api.md` describe the rule, the threshold and the stored invoice shipping.

## How verified

The configured test command (`bash scripts/test.sh`: type check, the API and page tests, and the invoice service tests) and `npm run build` both passed. No manual checks were made in this stage.

- AC1: test/free-shipping.test.ts "drops the shipping and the total by 7.50 when the goods reach 100.00 net, and restores them when a line goes" and test/invoices.test.ts "stores no shipping for goods of 100.00 net, and the total is the goods plus tax" - passed
- AC2: test/invoices.test.ts "stores 7.50 shipping for goods of 99.99 net" - passed
- AC3: test/free-shipping.test.ts "drops the shipping and the total by 7.50 when the goods reach 100.00 net, and restores them when a line goes" - passed
- AC4: test/free-shipping.test.ts "shows the shipping of the rule, and the list and the CSV show the same total as the order page" - passed
- AC5: test/invoices.test.ts "shows a Shipping row of 0.00 on a free-shipping invoice, and 7.50 on the others" and invoice-service/test_server.py "test_free_shipping_invoice_prints_a_shipping_row_of_zero" - passed
- AC6: test/invoices.test.ts "prints an invoice with stored shipping of 7.50 for goods of 100.00 or more, without a totals mismatch" and test/invoice-shipping-migration.test.ts "stores 750 for an invoice made before the column existed, and the column is then read back" - passed
- AC7: test/invoices.test.ts "saves the totals with shipping" - passed
- AC8: test/invoices.test.ts "charges the invoice total of a free-shipping invoice, with no 7.50 added" - passed
- AC9: test/totals.test.ts "takes the shipping of 15.00 into the net, and tax only on the goods" and test/returns-refund.test.ts (file passed) - passed
- AC10: test/docs.test.ts "states the free shipping rule of 100.00 net in the README, and no longer the flat 7.50" and "shows the camelCase shippingCents of an invoice in the API document, consistent with its totals" - passed
- AC11: test/free-shipping.test.ts "shows the 7.50 saved with the invoice everywhere, whatever the rule says now" and "sorts the invoiced order by the 7.50 saved with its invoice, not by the rule" - passed

Not verified: a manual check of the rendered pages in a browser; the migration on a database that holds real invoices (only the migration test was run); the heavy-order case of AC1 (see Risk and rollback).

## Risk and rollback

- Money: every order of 100.00 or more net that has no invoice yet ships free when it is invoiced. Orders placed at 7.50 can show a lower total once invoiced. The invoice total is what the customer pays.
- Open decision: an order above 30,000 g keeps 15.00 shipping even when its goods cost 100.00 or more. The spec's acceptance criterion 1 reads "shipping is 0.00" and does not mention the heavy rate. The approver should confirm this before merge.
- Invoices made before this change keep their saved shipping: the stored value, the printable check and the invoiced-order rule in the order page, the list and the CSV all read it.
- Rollback: revert the commit. The migration only adds a column with a default and a backfill, so it can stay after a revert, and invoices keep their stored values.

## Out of scope

- Shipping rules for other countries.
- Tax on shipping (shipping stays without tax).
- Return rules and refunds (a refund never pays back shipping, as before).
- Delivery dates and stock.
