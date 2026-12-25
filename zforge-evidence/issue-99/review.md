# Review of issue-99 (verify)

Reviewed the diff against origin/main by reading it, against zforge-evidence/issue-99/spec.md (acceptance criteria 1 to 11).

## Findings

1. The recorded test run (test-result.json, test-output.txt) failed with "Two migrations have the number 017" (017_discount_code.sql and 017_invoice_shipping.sql). Resolved: commit d8a0fbc gives the invoice shipping migration the number 018 (db/migrations/018_invoice_shipping.sql). On the current tree bash scripts/test.sh passes: 92 test files, 1347 tests. The recorded output is from before that commit; the workflow reruns the tests after this run.
2. The spec still names the migration `db/migrations/017_invoice_shipping.sql` in the Design and Risks sections. Open, not fixed here: the spec is a human-approved document and the number 018 is what the code uses. The spec text should be corrected by the approver or in a follow-up; the behaviour is unaffected.

## Spec compliance

- AC1 and AC2: totalsOf and shippingChargeCents in src/pricing/totals.ts; inclusive threshold 10000 cents (price.ts FREE_SHIPPING_FROM_CENTS). Covered by test/totals.test.ts boundary cases at 9999, 10000 and 10001, with and without tax.
- AC3: test/free-shipping.test.ts draft test in both directions.
- AC4: order page Shipping row (src/orders/pages.ts), HTML list and CSV totals through totalsOf (src/orders/routes.ts, src/orders/store.ts listOrderExport). Covered by test/free-shipping.test.ts.
- AC5 and AC6: invoice page Shipping row (src/invoices/pages.ts); printableInvoice passes the stored shipping_cents (src/invoices/store.ts). Covered by test/invoices.test.ts and test/free-shipping.test.ts.
- AC7 and AC8: createInvoice stores totals.shippingCents; payInvoice unchanged and charges invoice.totalCents. Covered by test/invoices.test.ts.
- AC9: shipping stays without tax (lineTaxCents only over lines); returns code is not in the diff. Covered by the tax cases in test/totals.test.ts.
- AC10: README.md and docs/api.md updated; test/docs.test.ts checks both.
- AC11: invoiceShippingByOrder used by the order page, the HTML list (including its sort by total) and the CSV. Covered by test/free-shipping.test.ts.

## Code quality

- No dead code found in the diff. The old orderTotals reduce that seeded shipping into the net is replaced by goodsNetCents plus the shipping charge.
- Edge cases: an order without lines has shipping 0 (shippingChargeCents); an invoice with no stored row uses the rule; the migration default 750 keeps old invoices exact.
- No unrelated changes found. The evidence files in the diff are the workflow's own records.

Result: no further defects found. One open item (finding 2), to be corrected in the spec.
