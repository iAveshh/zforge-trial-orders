# Review of issue-100 (heavy orders pay 15.00 shipping)

Reviewed: `git diff main...HEAD` (source, tests and docs), against `zforge-evidence/issue-100/spec.md` and the merged spec of issue-105 (`zforge-evidence/issue-105/spec.md`).

## Spec compliance

- AC1 (threshold, 30,000 g light, 30,001 g heavy): `shippingCents` in `src/pricing/totals.ts` returns 1500 only when the goods weigh strictly more than `HEAVY_WEIGHT_GRAMS`. Covered by `test/totals.test.ts` (boundary cases, both sides). Met.
- AC2 (uninvoiced heavy order shows 15.00 on the order page, list, CSV, invoice and printed invoice): `orders/routes.ts`, `orders/store.ts` (`listOrderExport`, `listLinesOf`), `invoices/store.ts` (`createInvoice` and `printableInvoice` send `shipping_cents`), `invoices/pages.ts` and `orders/pages.ts` (Shipping row). Covered by `test/heavy-shipping.test.ts` ("heavy orders, not invoiced"). Met.
- AC3 (invoiced before the change keeps its invoice totals everywhere; printed invoice sends 750): the order page, the list (`listInvoiceTotalsOf`), the CSV and the invoice all read the stored invoice totals; `invoiceShippingCents` derives 750 from the stored net. Covered by `test/heavy-shipping.test.ts` ("heavy orders invoiced before the change"). Met.
- AC4 (older invoices keep their stored totals): no schema change, shipping derived from the stored net. Covered by the `invoiceShippingCents` tests in `test/heavy-shipping.test.ts`. Met.
- AC5 (returns refund lines only): `lineNetCents` and `lineTaxCents` are unchanged and still take a line without weight. Covered by `test/returns-rules.test.ts` ("refunds only the price and tax of the returned lines, never shipping (AC5)"). Met.

## Correctness

- The order list sorts after building its rows, so the sort uses the totals it shows (`src/orders/routes.ts`, the `/orders` handler).
- The new SQL is parameterised (`ANY($1::int[])`) and the `products` joins are inner joins on an existing foreign key; no user input reaches the new queries.
- `invoiceShippingCents` for an order without lines returns 0, which matches `shippingCents`.
- Merge with issue-105: `orderPage` now takes both `shipping` (this change) and `mayCancelPlaced` (issue-105). No name, number or rule clash was found. The cancel rules and the layout of the action buttons are untouched by this diff, and the Shipping row sits between "Net, with shipping" and Tax without moving the actions. Test suite passes with both changes together.

## Deviations from the plan (not defects)

- The plan put the 30,000 g and 30,001 g boundary tests in `test/price.test.ts`. They are in `test/totals.test.ts` instead, which is the file that holds `orderTotals`. Coverage is the same.
- The plan said to change the `orderTotals` oracle in `test/orders-csv.test.ts` for heavy invoiced orders. That file is unchanged. Its oracle (line 271) uses live totals, which is correct for the light orders in that file. The heavy invoiced CSV case is covered by `test/heavy-shipping.test.ts`.

## Findings

1. Nit, left open: in `src/orders/routes.ts` the new import of `../invoices/store.js` sits above `../http/input.js`, out of alphabetical order used elsewhere in the file. Cosmetic only; not changed in this run.

No blocking findings.
