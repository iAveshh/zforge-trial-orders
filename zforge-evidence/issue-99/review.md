# Review of issue-99 (free shipping over 100)

Reviewed: `git diff origin/main...HEAD` (source, migration 017, docs, invoice-service tests, tests) against the spec in `zforge-evidence/issue-99/spec.md`.

## Spec compliance (acceptance criteria)

- AC1 (goods of 100.00 net or more ship 0.00): met. `src/pricing/price.ts` `shippingChargeCents` with `FREE_SHIPPING_FROM_CENTS = 10000`; `test/price.test.ts` cases at 9999, 10000, 10001 with and without tax.
- AC2 (below 100.00 net ships 7.50): met. `test/price.test.ts` (9999 gives 750); `test/invoices.test.ts` "stores 7.50 shipping for goods of 99.99 net".
- AC3 (draft total moves across the threshold both ways): met. `test/free-shipping.test.ts` "drops the shipping ... and restores them when a line goes".
- AC4 (order without invoice: Shipping row, list and CSV equal the order total): met. `test/free-shipping.test.ts` "shows the shipping of the rule ...".
- AC5 (invoice page and printed invoice show the stored shipping): met. Invoice page: `test/invoices.test.ts` "shows a Shipping row of 0.00 on a free-shipping invoice". Printed 0.00 row: `invoice-service/test_server.py` "free shipping invoice prints a shipping row of zero". No end-to-end TypeScript print test for a free-shipping invoice (open note 1).
- AC6 (invoice made before the change prints 7.50, no `totals_differ`): met. `test/invoices.test.ts` "prints an invoice with stored shipping of 7.50 ..."; `test/free-shipping.test.ts` "shows the 7.50 saved with the invoice everywhere ...".
- AC7 (new invoice stores the shipping it used): met. `src/invoices/store.ts` INSERT stores `totals.shippingCents`; `test/invoices.test.ts` "stores no shipping for goods of 100.00 net ...".
- AC8 (payment is for the invoice total): met. `test/invoices.test.ts` "charges the invoice total of a free-shipping invoice, with no 7.50 added" (amount 12000). `payInvoice` unchanged.
- AC9 (no tax on shipping; refunds never include shipping; returns print unchanged): met. `shippingCents` is added after tax; `src/returns/print.ts` still passes `show_shipping: false`; `test/returns-print.test.ts` unchanged and passing.
- AC10 (README and docs/api.md describe the rule; the invoice example shows the field): met. `test/docs.test.ts` added; `docs/api.md` example shows `shippingCents`.
- AC11 (invoiced order shows stored shipping in page, HTML list including sort, CSV; print matches): met. Page, list, CSV and print: `test/free-shipping.test.ts` "shows the 7.50 saved with the invoice everywhere ...". Sort by total on the stored-shipping total: `test/free-shipping.test.ts` "sorts the invoiced order by the 7.50 saved with its invoice, not by the rule", added in commit 0527cef after the reviewer raised the gap.

## Correctness

- The threshold uses goods net computed from lines alone; `totalsOf` takes the stored invoice shipping when present and the rule otherwise. Callers traced: `src/orders/routes.ts` (list, order page), `src/orders/store.ts` (`listOrderExport`), `src/invoices/store.ts` (`createInvoice`, `printableInvoice`). All use the one function.
- `createInvoice` passes `totals.shippingCents` to the invoice service and stores the same value. `printableInvoice` passes the stored value, so an old invoice is checked against its saved totals.
- No remaining caller of the flat constant for totals: `SHIPPING_CENTS` is used only in `price.ts` and in tests.
- `test-data/pricing-cases.json`: the "largest quantity and price" case now carries `shipping_cents: 0` because its goods exceed the threshold; expected totals changed accordingly. The Python test reads the same file, so both suites agree.
- Migration 017 adds a column with `DEFAULT 750`, so existing invoices keep 7.50.

No defects found in the diff.

## Code quality

- No dead code found. `orderTotals` is kept as a thin wrapper over `totalsOf` for the no-invoice path; it is used by the draft and placed-order paths.
- No unrelated changes: the diff touches the files the spec names, plus the tests and the shared pricing data.

## Findings and resolution

1. Test gap (reviewer, checkpoint pre-done, CONCERNS): no test checked the order list's sort by total for an invoiced order with stored shipping. Resolved: added the test named above; it passes (suite: 1320 tests passed). Committed as 0527cef and pushed to the PR branch.

## Open notes (not blocking)

1. No end-to-end TypeScript test prints a free-shipping invoice and checks the 0.00 row. The row is covered by the invoice-service Python test with `show_shipping` true and `shipping_cents` 0, and the invoice page is tested in TypeScript. Low risk: the printable invoice renders the same field.
