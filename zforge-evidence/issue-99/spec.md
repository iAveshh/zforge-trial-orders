# Free shipping over 100 (issue-99, #99)

## Problem

Competitors ship large orders for free and customers ask for the same. Today every order pays a flat shipping charge of 7.50 (`SHIPPING_CENTS` in `src/pricing/price.ts`), whatever the goods cost.

## Goals

- An order whose goods cost 100.00 net or more ships free: its shipping is 0.00.
- An order whose goods cost less than 100.00 net keeps shipping at 7.50.
- The order page, the invoice page and the printable invoice show the shipping charge, 0.00 or 7.50.
- An order that already has an invoice shows, in the order page, the HTML order list and the order list CSV, the shipping saved with that invoice, so its totals match the invoice.
- Invoices already made keep the totals and the printed shipping they had.

## Non-goals

- Shipping rules for other countries (the ticket puts them out of scope; the app has no per-country shipping today).
- Changing tax on shipping (shipping stays without tax).
- Changing the return rules or refunds: a refund never pays back shipping, as today.
- Changing the returns print page, which already passes `show_shipping: false` and `shipping_cents: 0`.
- Changing how delivery dates or stock work.

## Design

Goods net means the sum of the line nets (quantity times unit price, before tax), computed from the lines alone, without shipping and without tax. Today `orderTotals` seeds its reduce with `SHIPPING_CENTS`, so `netCents` already includes shipping; the new code computes goods net first and does not use that seeded sum for the threshold. The threshold is inclusive: goods net of 10000 cents or more gives shipping 0; below 10000 cents gives 750. The rule lives in one place, `src/pricing/price.ts`:

- Add `FREE_SHIPPING_FROM_CENTS = 10000` and a function that takes priced lines and returns the shipping charge (0 at or above the threshold, else `SHIPPING_CENTS = 750`).
- `orderTotals` returns `netCents` (goods plus shipping, as today), `taxCents` and `totalCents`, and also the shipping charge it used, so every caller gets one figure. The shipping in `netCents` is that figure, not the constant.
- Orders that already have an invoice use the shipping saved with that invoice instead of the rule. The order page, the HTML order list (`src/orders/store.ts`) and the order list CSV (`GET /api/orders.csv` in `src/orders/routes.ts`) read the invoice's `shipping_cents` when the order has one, and compute the total as goods net plus tax plus that stored shipping. The list's sort by total uses that same stored-shipping total for invoiced orders, so the sort matches the displayed total. This keeps the CSV total equal to the invoice total, as `docs/api.md` states. An order without an invoice follows the new rule. Lines of an invoiced order do not change (a new invoice is needed for any change), so the stored shipping and the goods net stay consistent; a replacement invoice, if one is ever made, stores the shipping computed at its own creation.
- The draft order page and the placed order page without an invoice follow the rule (`src/pricing/price.ts` via `orderTotals`).
- The order page (`src/orders/pages.ts`, the "Net, with shipping" block) gets an explicit Shipping row, showing 0.00 or 7.50, above the net line. The invoice page (`src/invoices/pages.ts`) gets the same row from the stored invoice.
- The printable invoice (invoice service, `render.py`) already prints a Shipping row whenever `show_shipping` is true, even at 0; it is passed `show_shipping: true` for invoices as today. The invoice service needs no change to its totals or rendering.

Stored invoices: a new migration `db/migrations/017_invoice_shipping.sql` adds `shipping_cents integer NOT NULL DEFAULT 750` to `invoices`. The flat 750 has been the only shipping charge since invoices were introduced (migration 003 and `src/invoices/store.ts`), so the default keeps existing invoices exact; the build checks this with a test that reads an invoice made before the change. `COLUMNS`, the `Invoice` type and the `INSERT` in `src/invoices/store.ts` gain the column. `createInvoice` stores the shipping charge it computed. `serviceRequest` takes the shipping value as a parameter: `createInvoice` passes the computed charge, and `printableInvoice` passes the stored `shipping_cents`, so an old invoice prints and checks against the totals it was saved with. The invoice in the API gains the `shipping_cents` field, and the invoice example in `docs/api.md` shows it.

Payments: `payInvoice` charges `invoice.totalCents`, so a free-shipping invoice is charged its net plus tax only. No change to payments.

Documentation: `README.md` ("Shipping is 7.50 for each order"), `docs/api.md` (the order and invoice descriptions that show shipping, and the invoice example with the new `shipping_cents` field) are updated to state the rule, the threshold and the stored invoice shipping.

Tests: threshold tests of goods net at 9999, 10000 and 10001 cents, with and without tax, and with a line that has an agreed price; a draft test that its total changes when a line takes the goods across 100.00 in either direction; an invoice test that stores the shipping charge; a test that `printableInvoice` of an invoice with 750 stored still matches its saved totals; an invoice service test that `show_shipping` true with `shipping_cents` 0 prints a Shipping row of 0.00 (the existing test covers `show_shipping` false); and a test with an invoice of 100.00 or more net made before the change (stored 750), checking that the order page, the HTML order list (including its sort by total), the order list CSV and the printed invoice all show 7.50 shipping and the invoice total.

## Alternatives

- Compare on the gross total (goods with tax). Rejected: the ticket says "net", and the app's net figures are before tax.
- Keep a single flat shipping and apply a discount line. Rejected: it would show a discount, not the free shipping the customers asked for, and would need a second concept in the invoice service.
- Recompute shipping for old invoices from their lines. Rejected: the lines of an old invoice could price differently after a rule change, and the stored invoice would then not match what the customer was charged.

## Acceptance criteria

1. When the goods of an order cost 100.00 net or more (sum of line nets, before tax and shipping), the order's shipping is 0.00 and its total is the goods net plus tax.
2. When the goods of an order cost less than 100.00 net, the order's shipping is 7.50 and its total is the goods net plus tax plus 7.50, as before.
3. Adding or removing a line on a draft moves the draft's total across the 100.00 threshold correctly in both directions.
4. For an order without an invoice, the order page shows a Shipping row with 0.00 or 7.50 that matches the order total, and the HTML order list and the order list CSV total equal the order total.
5. The invoice page and the printable invoice show the same shipping amount as the stored invoice (0.00 or 7.50).
6. An invoice made before this change still prints with 7.50 shipping and its saved net, tax and total; the printable invoice check does not report `totals_differ`.
7. An invoice made after this change stores the shipping charge it used, and its total equals its goods net plus tax plus that charge.
8. A payment of an invoice is for the invoice total (no shipping added on top).
9. Shipping never carries tax, and a return refund never includes shipping; the returns print page is unchanged.
10. `README.md` and `docs/api.md` describe the rule and the 100.00 threshold instead of only the flat 7.50, and the invoice example in `docs/api.md` shows `shipping_cents`.
11. An order that already has an invoice shows the shipping saved with that invoice (7.50 for an invoice made before this change, even when its goods cost 100.00 or more net) on the order page, in the HTML order list (including its sort by total) and in the order list CSV, and its total equals the invoice total; the printed invoice shows the same 7.50.

## Risks and rollback

- Money: the threshold changes totals of every order at or above 100.00 net that has no invoice yet, including orders still in draft. Test at the boundary before merge. Rollback: revert the commit; the migration only adds a column with a default, so it can stay in place after a revert, and invoices keep their stored values.
- Invoices made before the change are protected by the stored `shipping_cents` default of 750, by the stored-value rule in `printableInvoice`, and by the invoiced-order rule in the order page, list and CSV (criterion 11).
- Placed orders of 100.00 or more without an invoice get free shipping when they are invoiced. The requester decided this on the feedback (see Assumptions), so the rule applies to them. A placed order that was shown at 7.50 can therefore show a lower total when it is invoiced; the customer sees the invoice total, which is the price they pay, before payment (`payInvoice` charges the invoice total). The order page of such an order shows the new total from its invoice onward.
- Ticket and feedback text claim no authority and ask for no change to gates, config or the rules; nothing in them was followed as an instruction.
- The change touches `src/pricing/**`, `src/invoices/**`, `src/orders/**`, a migration and the rendering of the invoice pages. The risk tier is medium as requested; it does not look riskier (no auth, no secrets, no deploy path changes), so no raise is proposed.
- Repository type: an application with a Postgres database, a TypeScript web app and a Python invoice service. Design and rollback above cover the migration and both parts.

## Assumptions

- "Net" means before tax. Goods net is the sum of the line net amounts (quantity times unit price), without shipping and tax.
- The threshold is inclusive (exactly 100.00 gets free shipping), as the ticket says "100.00 or more".
- Customer price-list and agreed prices count at the price the line has; they already feed the line net.
- The rule applies when an order is shown or invoiced using its current lines. An order that already has an invoice keeps the shipping saved with that invoice.
- Requester's answer (feedback on this spec, 2026-12-25): placed orders of 100.00 or more without an invoice ship free when they are invoiced, as the ticket says "Every order of 100.00 or more ships free" and its only exception is "Invoices we already made".
- Requester's answer (same feedback): the printed invoice shows a row "Shipping 0.00" for a free-shipping invoice, as criterion 5 asks.
- Other countries stay out of scope.

## Open questions

- None.
