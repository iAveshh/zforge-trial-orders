# Review of issue-100 (heavy orders pay 15.00 shipping), verify stage

Scope: `git diff origin/main...HEAD` (src/pricing/price.ts, src/orders/store.ts, src/orders/routes.ts, src/orders/pages.ts, src/invoices/store.ts, src/invoices/routes.ts, src/invoices/pages.ts, README.md, docs/api.md, and the tests test/price.test.ts, test/orders.test.ts, test/heavy-shipping.test.ts, test/returns-rules.test.ts).

## Spec compliance

- AC1 (threshold): `shippingCents` returns 1500 only when the goods weigh strictly more than 30000 g, else 750. Tests: `test/price.test.ts` "charges 7.50 up to and including 30,000 g" and "charges 15.00 above 30,000 g". Result: passed (test-output.txt).
- AC2 (live heavy order shows 15.00 everywhere): order page, list, CSV and invoice (screen and printed). Tests: `test/heavy-shipping.test.ts` "heavy orders, not invoiced" (two tests). Result: passed.
- AC3 (invoice made before the change): order page, list, CSV and printed invoice show the stored invoice totals; the printed invoice sends 750. Test: `test/heavy-shipping.test.ts` "heavy orders invoiced before the change" / "shows the invoice totals everywhere, and prints it with 7.50 shipping". Result: passed.
- AC4 (old invoices keep stored totals): shipping is derived from the stored net (`invoiceShippingCents` in src/invoices/store.ts), no stored value is changed, no migration. Tests: `test/heavy-shipping.test.ts` "invoice shipping" (light and heavy). Result: passed.
- AC5 (returns never refund shipping): `lineNetCents` and `lineTaxCents` are unchanged and the refund path has no shipping term. Test: `test/returns-rules.test.ts` "refunds only the price and tax of the returned lines, never shipping (AC5)". Result: passed.

The test run passed: test-result.json exit 0, 1306 tests passed, typecheck and build exit 0.

## Correctness

- Invoiced orders use the invoice totals on the order page, in the list (rows and sort) and in the CSV export; live orders use `orderTotals`. These agree with what `createInvoice` stored.
- `createInvoice` still runs `checkSameTotals` against the service before locking, with the same `shippingCents(order.lines)` as the local totals.
- The loaders join `products` for `weight_grams`. The invoice totals are fetched only for the listed orders, so customer scoping is unchanged.
- The invoice service is not changed; the docs and README describe the rule.

## Code quality

- No dead code found in the diff. `SHIPPING_CENTS` is still exported and used for the light case.
- No unrelated changes found.

## Findings

Previous finding f-1 (the AC5 returns test name overstated what it checks) is fixed in commit 58a5360: the test is now named "refunds only the price and tax of the returned lines, never shipping (AC5)".

No open findings in this review.
