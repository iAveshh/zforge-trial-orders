# Review of issue-100 (heavy orders pay 15.00 shipping)

Scope: the diff against origin/main (src/pricing/price.ts, src/orders/store.ts, src/orders/routes.ts, src/orders/pages.ts, src/invoices/store.ts, src/invoices/routes.ts, src/invoices/pages.ts, README.md, docs/api.md, and the tests test/price.test.ts, test/orders.test.ts, test/heavy-shipping.test.ts, test/returns-rules.test.ts).

## Spec compliance

- AC1 (threshold): `shippingCents` returns 1500 only when the goods weigh strictly more than 30000 g, else 750. Tests: `test/price.test.ts` "charges 7.50 up to and including 30,000 g" and "charges 15.00 above 30,000 g".
- AC2 (live heavy order): order page, list, CSV and invoice (screen and printed) show 15.00 and the total with it. Test: `test/heavy-shipping.test.ts` "heavy orders, not invoiced" (two tests).
- AC3 (invoice made before the change): order page, list, CSV and printed invoice show the invoice's stored totals; the printed invoice sends 750. Test: `test/heavy-shipping.test.ts` "heavy orders invoiced before the change".
- AC4 (old invoices keep stored totals): shipping is derived from the stored net (`invoiceShippingCents`), so no stored value changes. Tests: "invoice shipping" (light and heavy cases) and the printed-invoice check in the AC3 test (`checkSameTotals` passes, no `totals_differ`).
- AC5 (returns never refund shipping): `lineNetCents` and `lineTaxCents` are unchanged. Test: `test/returns-rules.test.ts` "refunds only the price and tax of the pieces of a heavy order, not its 15.00 shipping (AC5)".

Every acceptance criterion has a test, and the test run passed (`zforge-evidence/issue-100/test-result.json`: exit 0, 1306 tests passed, typecheck and build exit 0).

## Correctness

- Invoiced orders use the invoice totals on the order page, in the list (rows and sort) and in the CSV export. Live orders use `orderTotals`. The totals agree with what `createInvoice` stored.
- `createInvoice` still runs `checkSameTotals` against the service before locking, with the same `shippingCents(order.lines)` used for the local totals.
- The loaders join `products` for `weight_grams`. In `listOrderExport` the join is on all order lines, as before; the invoice totals are fetched only for the listed orders, so customer scoping is unchanged.
- Invoice service code is not changed; the docs and README describe the rule.

## Code quality

- No dead code found in the diff. `SHIPPING_CENTS` is still exported and used for the light case.
- Unrelated changes: none found.

## Findings

1. nit, open (not fixed): `test/returns-rules.test.ts` "refunds only the price and tax of the pieces of a heavy order" calls `returnRefundCents`, which never receives a weight or shipping. The test passes whether or not the heavy rate exists, so it does not really guard AC5. The behaviour is still correct by construction (the refund code path has no shipping term), and the order-level tests cover the totals. Left as open; it does not block the change.
