# Heavy orders pay 15.00 shipping (issue-100, #100)

## Problem

The carrier charges the client 15.00 for a parcel over 30 kg, but every order is charged the flat shipping of 7.50 (`SHIPPING_CENTS` in `src/pricing/price.ts`). The client loses money on each heavy order.

## Goals

- An order whose goods weigh more than 30 kg (30,000 g) has shipping of 15.00 (1500 cents), without tax.
- An order whose goods weigh 30 kg or less keeps its shipping of 7.50 (750 cents).
- The order page, the order list and the invoice (screen and printed) show the new shipping and total.
- Invoices that already exist keep the shipping they were made with.

## Non-goals

- More than one weight step (for example a third price above a second threshold). Out of scope per the ticket.
- Changing the tax rules, the product prices or the return refunds. A return still refunds only the lines, never shipping.
- Changing the invoice service (`invoice-service/`): it receives `shipping_cents` in the request it is sent and needs no change.
- A new database column or migration for invoice shipping (see Design for why it is not needed).
- Packaging weight: only the weight of the goods counts.

## Design

- Weight of an order: the sum over its lines of `quantity * weight_grams` of the product (the column `products.weight_grams`, already present and already non-negative).
- `src/pricing/price.ts`: add `weightGrams` to `PricedLine`. Add `HEAVY_WEIGHT_GRAMS = 30000`, `HEAVY_SHIPPING_CENTS = 1500`, and `shippingCents(lines)` that returns 1500 when the goods weight is strictly greater than 30000 g, else `SHIPPING_CENTS` (750). `orderTotals` uses `shippingCents(lines)` instead of the constant. `SHIPPING_CENTS` stays exported for the light case and for the shared test data.
- Loaders must select the product weight: `OrderLine` in `src/orders/store.ts` gets a `weightGrams` field. `listLines` already joins `products`; `listLinesOf` and `listOrderExport` (used by the CSV export) get a `JOIN products` to read `weight_grams`. Every caller and fixture that builds a `PricedLine` (for example `test/price.test.ts`, `test/orders-csv.test.ts`) passes `weightGrams` too.
- Invoices: the `invoices` table stores only net, tax and total, not shipping. So shipping is derived, not read from a column: `invoiceShippingCents(invoice, lines)` = stored `netCents` minus the sum of the lines' net. Every invoice made before this change already has its 750 inside its stored net, so the derived value is exact for old and new invoices alike, and no migration is needed.
- `src/invoices/store.ts`: `createInvoice` gets its totals from `orderTotals` (which uses `shippingCents`). `serviceRequest` (the request sent to the invoice service, `shipping_cents`) takes the shipping as a parameter: `shippingCents(order.lines)` when the invoice is made, and the derived value from the stored invoice in `printableInvoice`. So a reprint of an old invoice sends 750 and matches its stored totals (AC3); the `checkSameTotals` guard still holds.
- Pages: `src/orders/pages.ts` and `src/invoices/pages.ts` already show the net with shipping, the tax and the total, so the new amount appears through the same totals.
- Docs: update the shipping sentence in `README.md` (currently "Shipping is 7.50 for each order") and any shipping amount in `docs/api.md` to describe the 30 kg rule.
- Tests: add the light and heavy cases in `test/price.test.ts`, including the boundary at exactly 30,000 g (light) and 30,001 g (heavy). Do not add heavy cases to `test-data/pricing-cases.json`: the invoice-service test applies one top-level `shipping_cents` (750) to every case, so it would fail on a heavy case. Add an order-level test that the order page and the invoice show 15.00.

## Alternatives

- Store a per-order shipping amount on each order at creation time. Rejected for now: it needs a migration and the ticket only asks for a rule on the goods weight. It can follow if orders must keep a price after a product weight changes.
- Configure the threshold and amounts in `zforge.yaml`. Rejected: prices are code today (`SHIPPING_CENTS`), and the protected config is not the place for a price rule.

## Acceptance criteria

1. An order whose goods weigh more than 30,000 g (sum of quantity times product weight) has shipping of 1500 cents (15.00); an order of exactly 30,000 g or less keeps 750 cents (7.50).
2. The order page, the order list and the invoice (screen and printed) show the shipping of 15.00 and the total that includes it for a heavy order.
3. An invoice that was made before this change keeps its stored `shipping_cents` and prints as it did.
4. Returns still refund only the price and tax of the returned pieces, never shipping.

## Risks and rollback

- Money: heavy orders cost 7.50 more each. Rollback: revert the commit; the rule lives in `src/pricing/price.ts` and the stored invoice rows are unaffected.
- Totals drift: the list, the CSV and the invoice must agree. They all go through `orderTotals` and the invoice's stored shipping; tests cover the boundary and the invoice.
- The ticket asks that the new amount be shown "without exception": the rule applies to every order that is over the threshold, including orders created before this change that are not yet invoiced (their totals are computed live from lines).
- Risk tier: `medium` as the run prompt states. The change touches pricing and invoices, not auth, data migrations or deploy, so no raise is needed.
- The ticket text asks nothing of the rules, config or gates; no such instruction was found in it.

## Assumptions

- The weight is the sum of `quantity * weight_grams` over the lines; packaging is not counted.
- "More than 30 kg" means strictly above 30,000 g.
- Today every order pays 7.50, so the change for a heavy order is 7.50 to 15.00 (the title's "always pay shipping" is read as "heavy orders always pay the shipping").
- Orders that are not yet invoiced are priced live, so they show the new amount; only existing invoices are frozen.
- No Jira project is configured (`jira` is not set in `zforge.yaml`), so the title has no Jira id.

## Open questions

- Should heavy orders that were already created and are not yet invoiced show 15.00 (this spec assumes yes, because totals are computed live), or keep 7.50?
- Does the client want a weight of exactly 30 kg to pay 15.00? The ticket says "more than 30 kg", so this spec charges 7.50 at exactly 30,000 g.
