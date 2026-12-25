# Review of issue-99 (free shipping over 100), verify stage

Reviewed: `git diff origin/main...HEAD` (src/pricing, src/invoices, src/orders, migration 017, README, docs/api.md, invoice-service tests, test-data, tests) against `zforge-evidence/issue-99/spec.md`.

## Spec compliance (acceptance criteria)

- AC1 (goods of 100.00 net or more ship 0.00, total is goods net plus tax): met. `src/pricing/totals.ts` `shippingChargeCents`; `test/totals.test.ts` "free shipping from 100.00 net" (9999, 10000, 10001 with and without tax).
- AC2 (below 100.00 net ships 7.50): met. `test/totals.test.ts` (9999 gives 750); `test/invoices.test.ts` "stores 7.50 shipping for goods of 99.99 net".
- AC3 (draft total moves across the threshold both ways): met. `test/free-shipping.test.ts` "drops the shipping and the total by 7.50 when the goods reach 100.00 net, and restores them when a line goes".
- AC4 (order without invoice: Shipping row, HTML list and CSV equal the order total): met. `test/free-shipping.test.ts` "shows the shipping of the rule, and the list and the CSV show the same total as the order page".
- AC5 (invoice page and printed invoice show the stored shipping): met. Invoice page: `test/invoices.test.ts` "shows a Shipping row of 0.00 on a free-shipping invoice, and 7.50 on the others". Printed row of 0.00: `invoice-service/test_server.py` "free_shipping_invoice_prints_a_shipping_row_of_zero".
- AC6 (invoice made before the change prints 7.50, no totals mismatch): met. `test/invoices.test.ts` "prints an invoice with stored shipping of 7.50 for goods of 100.00 or more, without a totals mismatch"; `test/free-shipping.test.ts` "shows the 7.50 saved with the invoice everywhere, whatever the rule says now".
- AC7 (new invoice stores the shipping it used): met. `src/invoices/store.ts` INSERT stores `totals.shippingCents`; `test/invoices.test.ts` "stores no shipping for goods of 100.00 net, and the total is the goods plus tax".
- AC8 (payment is for the invoice total): met. `test/invoices.test.ts` "charges the invoice total of a free-shipping invoice, with no 7.50 added". `payInvoice` unchanged.
- AC9 (no tax on shipping; refunds never include shipping; returns print unchanged): met. `shippingCents` is not added to tax; `src/returns/print.ts` still passes `show_shipping: false`; `test/returns-print.test.ts` unchanged and passing.
- AC10 (README and docs/api.md describe the rule; invoice example shows the field): met. `test/docs.test.ts` "states the free shipping rule of 100.00 net in the README, and no longer the flat 7.50" and "shows the camelCase shippingCents of an invoice in the API document, consistent with its totals".
- AC11 (invoiced order shows stored shipping on page, HTML list including sort, and CSV; print matches): met. `test/free-shipping.test.ts` "shows the 7.50 saved with the invoice everywhere, whatever the rule says now" and "sorts the invoiced order by the 7.50 saved with its invoice, not by the rule".

## Correctness

- Goods net is computed from the lines alone (`goodsNetCents`); `totalsOf` takes the stored invoice shipping when present and the rule otherwise. Callers traced: `src/orders/routes.ts` (list and order page), `src/orders/store.ts` (`listOrderExport`), `src/invoices/store.ts` (`createInvoice`, `printableInvoice`). All use the same function.
- `createInvoice` passes `totals.shippingCents` to the invoice service and stores the same value. `printableInvoice` passes the stored value, so an old invoice is checked against its saved totals.
- `SHIPPING_CENTS` is used for totals only through `shippingChargeCents`; no other caller of the flat constant remains outside tests.
- `test-data/pricing-cases.json`: the "largest quantity and price" case now carries `shipping_cents: 0` because its goods exceed the threshold; expected totals changed accordingly. The Python test reads the same file, so both suites agree.
- Migration 017 adds the column with `DEFAULT 750`, so existing invoices keep 7.50.
- No defects found in this diff.

## Code quality

- No dead code found. `orderTotals` is a thin wrapper over `totalsOf` for the no-invoice path and is used by the draft and placed-order paths.
- No unrelated changes: the diff touches the files the spec names, plus tests and the shared pricing data.

## Findings and resolution

No new findings in this verify run. The finding from the earlier review (sort by total for an invoiced order with stored shipping had no test) was already resolved: the test "sorts the invoiced order by the 7.50 saved with its invoice, not by the rule" exists and passes.

## Open notes (not blocking)

1. Naming: spec criterion 10 and the Design section say the API field is `shipping_cents`. The invoice API uses camelCase everywhere (`netCents`, `taxCents`, `totalCents`), so the field is `shippingCents` in `docs/api.md` and in code. This is a deliberate match to the existing API, not a defect; a human approver should confirm the name against the spec wording.
2. The shared pricing case "largest quantity and price" now uses shipping 0, so that case no longer covers the 750 path at large amounts. The 750 path is still covered by the other shared cases and by `test/totals.test.ts`.
3. No end-to-end TypeScript test prints a free-shipping invoice and checks the 0.00 row. The row is covered by the invoice-service Python test and the invoice page test in TypeScript. Low risk: the printable invoice renders the same field.
