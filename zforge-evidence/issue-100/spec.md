# Heavy orders pay 15.00 shipping (issue-100, #100)

## Problem

The carrier charges the client 15.00 for a parcel over 30 kg, but every order is charged the flat shipping of 7.50 (`SHIPPING_CENTS` in `src/pricing/price.ts`). The client loses money on each heavy order.

## Goals

- An order whose goods weigh more than 30 kg (30,000 g) has shipping of 15.00 (1500 cents), without tax.
- An order whose goods weigh 30 kg or less keeps its shipping of 7.50 (750 cents).
- The order page, the order list, the CSV export and the invoice (screen and printed) show the new shipping and total for a heavy order that is not invoiced yet.
- An order that already has an invoice keeps the totals of that invoice on the order page, in the order list, in the CSV export and on the printed invoice, so that they match the invoice.
- Invoices that already exist keep the totals they were made with.

## Non-goals

- More than one weight step (for example a third price above a second threshold). Out of scope per the ticket.
- Changing the tax rules, the product prices or the return refunds. A return still refunds only the lines, never shipping.
- Changing the invoice service (`invoice-service/`): it receives `shipping_cents` in the request it is sent and needs no change.
- A new database column or migration for invoice shipping (see Design for why it is not needed).
- Packaging weight: only the weight of the goods counts.
- Changing `lineNetCents` and `lineTaxCents`: they keep taking a line without a weight, because `src/returns/refund.ts` and `src/returns/print.ts` call them without one. Only the order totals need the weight.

## Design

- Weight of an order: the sum over its lines of `quantity * weight_grams` of the product (the column `products.weight_grams`, already present and already non-negative).
- `src/pricing/price.ts`: keep `PricedLine`, `lineNetCents` and `lineTaxCents` as they are. Add `HEAVY_WEIGHT_GRAMS = 30000`, `HEAVY_SHIPPING_CENTS = 1500`, and `shippingCents(lines)` that takes lines with a weight (`WeighedLine`: a `PricedLine` with `weightGrams`) and returns 1500 when the goods weight is strictly greater than 30000 g, else `SHIPPING_CENTS` (750). `orderTotals` takes `WeighedLine[]` and uses `shippingCents(lines)` instead of the constant. `SHIPPING_CENTS` stays exported for the light case and for the shared test data.
- `invoiceShippingCents(invoice, lines)` = the stored `netCents` of the invoice minus the sum of the lines' net (`lineNetCents`). It is derived, not read from a column: the `invoices` table stores only net, tax and total. Every invoice made before this change already has its 750 inside its stored net, so the derived value is exact for old and new invoices alike, and no migration is needed.
- Loaders must select the product weight: `OrderLine` in `src/orders/store.ts` gets a `weightGrams` field. `listLines` already joins `products`; `listLinesOf` gets a `JOIN products` to read `weight_grams`. The CSV export (`listOrderExport`) gets the same join. Every caller and fixture that builds a weighed line passes `weightGrams` too (for example `test/price.test.ts`, `test/orders-csv.test.ts`). Lines given to `lineNetCents` and `lineTaxCents` in the returns code need no weight.
- Invoiced orders: when an order has an invoice, its totals are the invoice's stored `netCents`, `taxCents` and `totalCents`, not a fresh `orderTotals`. This applies to:
  - the order page (`src/orders/routes.ts` line 122, which passes the invoice totals to `orderPage`; the Shipping row is `invoiceShippingCents`);
  - the order list (`src/orders/routes.ts` lines 99-102 compute each row's totals; they take the invoice totals for invoiced orders, and the list's sort by total uses the same totals, so a row sorts by the total it shows). The list loads each order's invoice totals with one query that joins the `invoices` table for the listed orders;
  - the CSV export (`listOrderExport` joins the invoice totals, as `docs/api.md` already says the CSV `total` is the invoice total when the order is invoiced).
  Orders without an invoice are priced live with `orderTotals`.
- `src/invoices/store.ts`: `createInvoice` gets its totals from `orderTotals` (which uses `shippingCents`). `serviceRequest(pool, order, invoice | undefined, shippingCents: number)` takes the shipping as a parameter: `shippingCents(order.lines)` when the invoice is made, and `invoiceShippingCents(invoice, order.lines)` in `printableInvoice`. The invoice page route (`src/invoices/routes.ts`, or wherever the invoice page is rendered) loads the order's lines to compute `invoiceShippingCents` for its Shipping row. So a reprint of an old invoice sends 750 and matches its stored totals (AC4); the `checkSameTotals` guard still holds.
- Pages: `src/orders/pages.ts` and `src/invoices/pages.ts` get a Shipping row that shows the shipping amount (`shippingCents` for a live order, `invoiceShippingCents` for an invoiced order). The row goes between the "Net, with shipping" row and the Tax row, so the order is Net, with shipping, Shipping, Tax, Total. The order list shows only the right total (no Shipping row there).
- Docs: update the shipping sentence in `README.md` (currently "Shipping is 7.50 for each order") and any shipping amount in `docs/api.md` to describe the 30 kg rule.
- Tests:
  - `test/price.test.ts`: the light and heavy cases, including the boundary at exactly 30,000 g (light) and 30,001 g (heavy).
  - Do not add heavy cases to `test-data/pricing-cases.json`: the invoice-service test applies one top-level `shipping_cents` (750) to every case, so it would fail on a heavy case.
  - `test/orders.test.ts`: the test "shows the net with shipping, the tax and the total on every status" counts exactly three rows; change it to expect four rows (with the Shipping row between Net and Tax), and update its row regexes (they check adjacent Net, Tax and Total rows). Keep it for light orders.
  - `test/orders.test.ts`: the test that compares `listLinesOf` output with an exact `toEqual` changes to include `weightGrams`.
  - `test/orders-csv.test.ts`: the CSV oracle `orderTotals(...)` gets `weightGrams` on its lines; for an invoiced heavy order the expected total is the invoice's total, not the live total.
  - New order-level test: a heavy order that is not invoiced shows 15.00 shipping on the order page, in the list and in the CSV export, and its invoice shows 15.00 too.
  - New test: a heavy order invoiced before the change. Setup: the test inserts the order's invoice row directly, with net including 750 (as the rule made invoices before the change), and the invoice-service stub returns totals computed from the `shipping_cents` it receives. The order page, the list, the CSV export and the printed invoice then show the invoice's totals; the printed invoice sends 750 and matches the stored totals.

## Alternatives

- Store a per-order shipping amount on each order at creation time. Rejected for now: it needs a migration and the ticket only asks for a rule on the goods weight. It can follow if orders must keep a price after a product weight changes.
- Configure the threshold and amounts in `zforge.yaml`. Rejected: prices are code today (`SHIPPING_CENTS`), and the protected config is not the place for a price rule.
- Put `weightGrams` into `PricedLine` and every line function. Rejected: the returns code calls `lineNetCents` and `lineTaxCents` without a weight, so only the order totals take the weight, through `WeighedLine`.

## Acceptance criteria

1. An order whose goods weigh more than 30,000 g (sum of quantity times product weight) has shipping of 1500 cents (15.00); an order of exactly 30,000 g or less keeps 750 cents (7.50).
2. For a heavy order that is not invoiced, the order page, the order list, the CSV export and the invoice (screen and printed) show the shipping of 15.00 and the total that includes it; the order page and the invoice show a Shipping row, and the order list shows only the total.
3. A heavy order that already has an invoice made before this change shows that invoice's own totals (net with 750 shipping, tax and total) on the order page, in the order list, in the CSV export and on the printed invoice, so they all match the invoice; the printed invoice sends 750 shipping to the invoice service.
4. An invoice that was made before this change keeps its stored totals (there is no stored `shipping_cents` column; its shipping is derived from the stored net) and prints as it did.
5. Returns still refund only the price and tax of the returned pieces, never shipping.

## Risks and rollback

- Money: heavy orders cost 7.50 more each. Rollback: revert the commit; the rule lives in `src/pricing/price.ts` and the stored invoice rows are unaffected.
- Totals drift: the order page, the list, the CSV and the invoice must agree. Invoiced orders use the stored invoice totals; live orders use `orderTotals`; tests cover the boundary, a heavy invoiced order and the printed invoice.
- Rollback is not only a revert of the code: invoices made under the new rule store 1500 net. After a revert, the reprint of such an invoice would send 750 and fail `checkSameTotals` (`totals_differ`). Before a revert, any heavy invoice made under the new rule must be left alone; the stored rows themselves are never changed by this change.
- The ticket asks that the new amount be shown "without exception": the rule applies to every order that is over the threshold, including orders created before this change that are not yet invoiced (their totals are computed live from lines).
- Risk tier: `medium` as the run prompt states. The change touches pricing, invoices and the order list and CSV, not auth, data migrations or deploy, so no raise is needed.
- The ticket and the revision request ask nothing of the rules, config or gates; no such instruction was found in them.

## Assumptions

- The weight is the sum of `quantity * weight_grams` over the lines; packaging is not counted.
- "More than 30 kg" means strictly above 30,000 g. Exactly 30 kg pays 7.50 (answered in the ticket's "Up to 30 kg nothing changes" and confirmed by the revision request).
- Today every order pays 7.50, so the change for a heavy order is 7.50 to 15.00 (the title's "always pay shipping" is read as "heavy orders always pay the shipping").
- Orders that are not yet invoiced are priced live and show 15.00 (answered in the ticket: "Every order over 30 kg pays 15.00 for shipping, without exception", confirmed by the revision request); only existing invoices are frozen.
- The invoice's `netCents` includes its shipping, so the shipping of an invoice is its net minus its lines' net.
- No Jira project is configured (`jira` is not set in `zforge.yaml`), so the title has no Jira id.

## Open questions

None.
