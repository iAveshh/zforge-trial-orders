# Free shipping over 100

## Why
Competitors ship large orders for free and customers ask for the same. An order whose goods cost 100.00 net or more now ships free; smaller orders keep the flat 7.50. The order page, the invoice page and the printable invoice show the shipping charge.

## What changed
- `src/pricing/price.ts` and `src/pricing/totals.ts`: a threshold of 100.00 net (inclusive) on the goods, computed from the lines without shipping and tax. `orderTotals` returns the shipping it used, and the totals take the shipping saved with an invoice when the order has one.
- Invoices store the shipping they were made with (migration 017 adds `shipping_cents`, default 750, so invoices made before the change keep 7.50). The invoice service receives the stored value when an invoice is printed, so an old invoice prints and checks against its saved totals.
- Orders that already have an invoice show the saved shipping on the order page, in the HTML order list (including its sort by total) and in the order list CSV, so their totals match the invoice.
- The order page and the invoice page show a Shipping row (0.00 or 7.50). The printable invoice shows the same row.
- `README.md` and `docs/api.md` describe the rule, the threshold and the saved invoice shipping; the invoice example shows `shippingCents`.

## How verified
Commands run:
- `bash scripts/test.sh`: type check, the TypeScript suite and the Python invoice-service suite. Passed.
- `npm run build`: passed.

Tests of the acceptance criteria:
- AC1: `test/totals.test.ts` "free shipping from 100.00 net" (goods of 10000 and 10001 cents, with and without tax); `test/free-shipping.test.ts` "drops the shipping and the total by 7.50 when the goods reach 100.00 net, and restores them when a line goes" - passed
- AC2: `test/totals.test.ts` "free shipping from 100.00 net" (goods of 9999 cents ship for 750); `test/invoices.test.ts` "stores 7.50 shipping for goods of 99.99 net" - passed
- AC3: `test/free-shipping.test.ts` "drops the shipping and the total by 7.50 when the goods reach 100.00 net, and restores them when a line goes" - passed
- AC4: `test/free-shipping.test.ts` "shows the shipping of the rule, and the list and the CSV show the same total as the order page" - passed
- AC5: `test/invoices.test.ts` "shows a Shipping row of 0.00 on a free-shipping invoice, and 7.50 on the others" (invoice page); `invoice-service/test_server.py` "test_free_shipping_invoice_prints_a_shipping_row_of_zero" (printed invoice) - passed
- AC6: `test/invoices.test.ts` "prints an invoice with stored shipping of 7.50 for goods of 100.00 or more, without a totals mismatch"; `test/free-shipping.test.ts` "shows the 7.50 saved with the invoice everywhere, whatever the rule says now" - passed
- AC7: `test/invoices.test.ts` "stores no shipping for goods of 100.00 net, and the total is the goods plus tax" - passed
- AC8: `test/invoices.test.ts` "charges the invoice total of a free-shipping invoice, with no 7.50 added" - passed
- AC9: `test/returns-print.test.ts` (unchanged, passing: the credit note has `show_shipping: false`); `test/totals.test.ts` "computes one line" and the rule cases (shipping has no tax) - passed
- AC10: `test/docs.test.ts` "states the free shipping rule of 100.00 net in the README, and no longer the flat 7.50"; `test/docs.test.ts` "shows the camelCase shippingCents of an invoice in the API document, consistent with its totals" - passed
- AC11: `test/free-shipping.test.ts` "shows the 7.50 saved with the invoice everywhere, whatever the rule says now" (order page, list, CSV and printed invoice) and "sorts the invoiced order by the 7.50 saved with its invoice, not by the rule" - passed

Manual checks: none.

Not verified: no browser check of the rendered pages. Shipping rules for other countries are out of scope.

## Risk and rollback
The threshold changes the totals of every order at or above 100.00 net that has no invoice yet, including drafts and placed orders. Those orders show and invoice at the new total; the invoice total is the price the customer pays. Invoices made before the change keep their saved shipping (7.50), and the order page, list and CSV show that saved value for them.

Rollback: revert the change. The migration only adds a column with a default and can stay in place; invoices keep their stored values.

## Out of scope
Shipping rules for other countries, tax on shipping, refunds of shipping, the returns print page (it already prints no shipping), and changes to delivery dates or stock.
