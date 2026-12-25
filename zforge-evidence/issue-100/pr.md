# Heavy orders pay 15.00 shipping

## Why

The carrier charges the client 15.00 for a parcel over 30 kg, but every order paid the flat shipping of 7.50. The client lost money on each heavy order.

## What changed

- Shipping is 15.00 (1500 cents, without tax) when the goods of an order weigh more than 30,000 g together (quantity times product weight). An order of 30,000 g or less keeps 7.50.
- Orders that are not invoiced are priced live: the order page, the order list, the CSV export and the invoice (screen and printed) show the new shipping and total. The order page and the invoice have a Shipping row between "Net, with shipping" and Tax.
- An order that already has an invoice shows that invoice's own totals on the order page, in the order list, in the CSV export and on the printed invoice. Its shipping is read back from the stored net, so invoices made before this change keep their totals and print as before. The printed invoice sends the invoice's own shipping to the invoice service.
- Returns still refund only the price and tax of the returned pieces, never shipping.
- The README and `docs/api.md` describe the 30 kg rule.

## How verified

The test command (`bash scripts/test.sh`) and the build (`npm run build`) passed: typecheck, all tests, and the build, exit 0 (recorded in the test evidence).

- AC1: test/price.test.ts "heavy orders" "charges 7.50 up to and including 30,000 g" and "charges 15.00 above 30,000 g" - passed
- AC2: test/heavy-shipping.test.ts "heavy orders, not invoiced" "charges 15.00 shipping on the order page, the list and the CSV, with the total that includes it" and "shows the 15.00 shipping on the invoice and the printed invoice, which sends it to the service" - passed
- AC3: test/heavy-shipping.test.ts "heavy orders invoiced before the change" "shows the invoice totals everywhere, and prints it with 7.50 shipping" - passed
- AC4: test/heavy-shipping.test.ts "invoice shipping" "is the stored net less the goods of a light invoice" and "is the stored net less the goods of a heavy invoice" - passed
- AC5: test/returns-rules.test.ts "refunds only the price and tax of the returned lines, never shipping (AC5)" - passed

Not verified:
- AC5 is checked on the refund function directly. The test does not carry a weight, so it would also pass without the heavy rate; the refund code path has no shipping term, which the review read confirmed.
- No manual browser check of the pages was made.
- The change to test/orders-csv.test.ts listed in the plan was not made; the CSV total is covered by test/heavy-shipping.test.ts instead.
- The security review found no issue (see the security evidence).

## Risk and rollback

Heavy orders cost 7.50 more each. Rollback: revert the commit. Stored invoice rows are not changed by this change. An invoice made under the new rule stores 1500 shipping; after a revert, reprinting such an invoice would fail the totals check, so leave those invoices alone before reverting.

## Out of scope

More than one weight step; packaging weight; changes to tax, product prices, returns refunds or the invoice service; a per-order shipping column or migration.
