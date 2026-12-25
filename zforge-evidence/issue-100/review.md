# Review

Reviewed `git diff origin/main...HEAD` (source, tests, docs) against `zforge-evidence/issue-100/spec.md` and `plan.md`. Tier: medium.

## Spec compliance

- AC1 (30,000 g boundary, 750 vs 1500): `shippingCents` in `src/pricing/totals.ts` uses strict `>`; boundary tested in `test/totals.test.ts`. Met.
- AC2 (heavy, not invoiced: order page, list, CSV, invoice show 15.00): `src/orders/routes.ts`, `src/orders/store.ts` (`listOrderExport`, `listLinesOf`), `src/invoices/store.ts` (`createInvoice`, `printableInvoice`) and the pages. Tested in `test/heavy-shipping.test.ts` ("heavy orders, not invoiced"). Met.
- AC3 (heavy, invoiced before the change: stored totals everywhere, 750 sent to the service): invoiced orders use `listInvoiceTotalsOf` in the list, the order page and the CSV; the printed invoice derives 750 via `invoiceShippingCents`. Tested in `test/heavy-shipping.test.ts` ("heavy orders invoiced before the change"). Met.
- AC4 (old invoices keep stored totals, no migration): `invoiceShippingCents` derives shipping from the stored net. Tested in `test/heavy-shipping.test.ts` ("invoice shipping"). Met.
- AC5 (returns never refund shipping): `returnRefundCents` is unchanged; `test/returns-rules.test.ts` adds the AC5 case. Met.

## Plan deviations

- The spec's Design puts `shippingCents` in `src/pricing/price.ts`; it is in `src/pricing/totals.ts` instead, next to `orderTotals`, which uses it. `price.ts` holds only the constants (`HEAVY_SHIPPING_CENTS`, `HEAVY_WEIGHT_GRAMS`). The result is the same; no change needed.
- The spec named `test/price.test.ts`; the rule tests live in `test/totals.test.ts` for the same reason. The boundary cases (30,000 g light, 30,001 g heavy) are in `test/totals.test.ts`. A fresh run of `bash scripts/test.sh` after the review shows 86 files and 1312 tests, all passing, which includes this file.

## Correctness and quality

- `lineNetCents` and `lineTaxCents` still take a `PricedLine` with no weight, as the spec requires; the returns code is untouched.
- Every query that now reads weight joins `products` (`listLines`, `listLinesOf`, `listOrderExport`). `products` is the FK target of `order_lines.product_id`, so the join drops no lines.
- The order list computes totals per row from the invoice or the lines, and the sort uses the same totals.
- No dead code found; no unrelated changes found in the source diff.

## Findings

No open findings. No code changes were needed in this review, so nothing was committed for it.

Verdict: no blocking issues; the change meets the spec.
