# Heavy orders pay 15.00 shipping

## Why

The carrier charges the client 15.00 for a parcel over 30 kg, but every order was charged the flat shipping of 7.50, so the client lost money on each heavy order. This change charges 15.00 shipping for an order whose goods weigh more than 30 kg, and keeps 7.50 for any other order.

## What changed

- Shipping is now chosen from the weight of the goods: the sum of quantity times product weight over the order's lines. Above 30,000 g it is 15.00 (1500 cents), at or below it is 7.50 (750 cents). Shipping stays without tax, and an order without lines still costs nothing.
- Orders that are not invoiced yet are priced live, so the order page, the order list, the CSV export and the invoice (screen and printed) show the new shipping and total for a heavy order.
- An order that already has an invoice shows that invoice's own totals on the order page, in the order list and in the CSV export, and the printed invoice matches them. The shipping of an existing invoice is read back from its stored net, so no column or migration was added, and invoices made before this change keep their totals.
- The order page and the invoice page show a Shipping row between "Net, with shipping" and Tax. The order list shows only the total.
- The README and the API documentation describe the 30 kg rule.
- Returns are unchanged: a return refunds only the price and tax of the returned pieces, never shipping.

## How verified

- AC1: test/totals.test.ts, "charges 7.50 up to and including 30,000 g" and "charges 15.00 above 30,000 g" - passed
- AC2: test/heavy-shipping.test.ts, "heavy orders, not invoiced" (order page, list, CSV and invoice with 15.00 shipping) - passed
- AC3: test/heavy-shipping.test.ts, "heavy orders invoiced before the change" (the invoice's own totals on every page, and the printed invoice sends 750) - passed
- AC4: test/heavy-shipping.test.ts, "invoice shipping" (shipping read back from the stored net for light and heavy invoices) - passed
- AC5: test/returns-rules.test.ts, "refunds only the price and tax of the returned lines, never shipping (AC5)" - passed

The full suite (`bash scripts/test.sh`, which includes the typecheck) and `npm run build` both pass.

Not verified: no manual check in a browser. The boundary tests for 30,000 g and 30,001 g live in test/totals.test.ts rather than test/price.test.ts, as the plan said; the cases are the same.

## Risk and rollback

- Cost: each heavy order now pays 7.50 more shipping, as the ticket asks.
- Totals must agree across the order page, the list, the CSV and the invoice. Invoiced orders use the stored invoice totals and other orders use the live totals; the tests cover the boundary, an invoiced heavy order and the printed invoice.
- Rollback: revert the change. No database migration is involved. Invoices made under the new rule store the 15.00 shipping in their net, so after a revert, reprinting such an invoice would send 750 and fail the totals check. Those invoices must be left alone before a revert.

## Out of scope

- More than one weight step (a third price above a second threshold).
- Packaging weight: only the goods count.
- Changes to tax rules, product prices, returns refunds or the invoice service.
- A stored per-order shipping amount.
