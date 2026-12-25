# Review

Reviewed `git diff main...HEAD` (source, tests, docs) against `zforge-evidence/issue-100/spec.md` and `plan.md`. Tier: medium. Read by hand; `/code-review` was not run in this stage.

## Spec compliance

- AC1 (30,000 g boundary, 750 vs 1500): `shippingCents` in `src/pricing/totals.ts` uses a strict `>` against `HEAVY_WEIGHT_GRAMS`; the boundary is tested in `test/totals.test.ts` ("heavy orders"). Met.
- AC2 (heavy, not invoiced: order page, list, CSV and invoice show 15.00): `src/orders/routes.ts`, `src/orders/store.ts` (`listLinesOf`, `listOrderExport`), `src/invoices/store.ts` (`createInvoice`, `printableInvoice`) and the pages. Tested in `test/heavy-shipping.test.ts` ("heavy orders, not invoiced"). Met.
- AC3 (heavy, invoiced before the change: stored totals everywhere, 750 sent to the service): the list, the order page and the CSV use `listInvoiceTotalsOf`; the printed invoice derives 750 through `invoiceShippingCents`. Tested in `test/heavy-shipping.test.ts` ("heavy orders invoiced before the change"). Met.
- AC4 (old invoices keep stored totals, no migration): `invoiceShippingCents` derives shipping from the stored net. Tested in `test/heavy-shipping.test.ts` ("invoice shipping"). Met.
- AC5 (returns never refund shipping): `lineNetCents` and `lineTaxCents` are unchanged and the returns code is untouched; `test/returns-rules.test.ts` ("refunds only the price and tax of the returned lines, never shipping (AC5)"). Met.

## Plan deviations

- The spec puts `shippingCents` in `src/pricing/price.ts`; it lives in `src/pricing/totals.ts` next to `orderTotals`, which uses it. `price.ts` holds only the constants. The result is the same; no change needed.

## Correctness and quality

- `lineNetCents` and `lineTaxCents` still take a `PricedLine` with no weight, as the spec requires.
- Every query that now reads the weight joins `products` (`listLines`, `listLinesOf`, `listOrderExport`). `products` is the foreign key target of `order_lines.product_id`, so the join drops no lines.
- The order list computes each row's totals from the invoice or the lines, and `sortOrders` sorts on those same row totals (`src/orders/routes.ts`).
- `invoiceShippingCents` is imported by `src/orders/routes.ts` from `src/invoices/store.ts`; no import cycle with the routes.
- No dead code found; no unrelated changes found in the source diff.

## Findings

No open findings. No code changes were needed in this review, so nothing was committed for it.

Verdict: no blocking issues; the change meets the spec.
