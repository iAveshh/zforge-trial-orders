# Heavy orders pay 15.00 shipping

## Why

The carrier charges us 15.00 for a parcel over 30 kg, but every order was charged the flat 7.50 shipping. Each heavy order lost money. Orders of 30 kg or less keep 7.50.

## What changed

- Pricing: an order whose goods weigh more than 30,000 g (sum of quantity times product weight) has shipping of 1500 cents, without tax. Orders of exactly 30,000 g or less keep 750 cents.
- Orders not yet invoiced are priced live, so the order page, the order list, the CSV export and the invoice (screen and printed) show the new shipping and total. The order page and the invoice show a Shipping row between "Net, with shipping" and Tax; the order list shows only the total.
- Invoiced orders show their invoice's stored totals on the order page, in the order list and in the CSV export, so they match the invoice. An invoice made before this change keeps its stored totals; its shipping is read back from its stored net, so no migration or new column is needed.
- The printed invoice sends the invoice's own shipping to the invoice service, so a reprint of an old invoice still matches its stored totals.
- Returns are unchanged: they refund only the price and tax of the returned pieces, never shipping.
- README and docs/api.md describe the 30 kg rule.

## How verified

Automated tests: `bash scripts/test.sh` (type check and the full test suite) and `npm run build` both pass.

- AC1: test/totals.test.ts, "heavy orders" (charges 7.50 up to and including 30,000 g; charges 15.00 above 30,000 g) - passed
- AC2: test/heavy-shipping.test.ts, "heavy orders, not invoiced" (15.00 shipping on the order page, the list and the CSV; the invoice and printed invoice show 15.00) - passed
- AC3: test/heavy-shipping.test.ts, "heavy orders invoiced before the change" (invoice totals on the order page, the list, the CSV and the printed invoice; the printed invoice sends 750) - passed
- AC4: test/heavy-shipping.test.ts, "invoice shipping" (the shipping of a light and a heavy invoice is its stored net less its goods) - passed
- AC5: test/returns-rules.test.ts, "refunds only the price and tax of the returned lines, never shipping (AC5)" - passed

Manual checks: none.

Not verified: a browser walk-through of the pages and the printed invoice against the live invoice service. The tests cover these through the HTTP routes and a stubbed invoice service.

## Risk and rollback

- Money: heavy orders pay 7.50 more each. Rollback: revert this change; the rule lives in src/pricing/price.ts and src/pricing/totals.ts, and stored invoice rows are not changed by it.
- Invoices made under the new rule store 1500 net. After a revert, a reprint of such an invoice would send 750 and fail the totals check (`totals_differ`). Leave heavy invoices made under the new rule alone before any revert.
- Totals must agree across the order page, the list, the CSV and the invoice. Invoiced orders use the stored invoice totals; live orders use the pricing rule. Tests cover the boundary, a heavy invoiced order and the printed invoice.

## Out of scope

- More than one weight step (for example a third price above a second threshold).
- Packaging weight: only the weight of the goods counts.
- Changes to tax rules, product prices, return refunds or the invoice service.
- A stored per-order shipping amount or a database migration for invoice shipping.
- Configuring the threshold and amounts in zforge.yaml.
