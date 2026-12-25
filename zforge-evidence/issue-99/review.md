# Review of issue-99 (free shipping on goods of 100.00 or more)

Reviewed: `git diff origin/main...HEAD` (all of src, the migration, tests, docs, README, invoice-service tests and test data) against `zforge-evidence/issue-99/spec.md` and `plan.md`. No changes of other tickets were named in the run prompt, so no clash check against other tickets was made in this run. An independent reviewer read the same artefacts for the pre-done checkpoint and answered CONCERNS (not STOP); its points are recorded below.

## Spec compliance

- AC1 (goods of 100.00 or more ship free): `shippingChargeCents` in `src/pricing/totals.ts` returns 0 from `FREE_SHIPPING_FROM_CENTS` (10000) up, for orders at or under 30,000 g. Heavy orders are not free, see finding 1. Met for the non-heavy case; tests `test/free-shipping.test.ts` (draft across the threshold) and `test/invoices.test.ts` ("stores no shipping for goods of 100.00 net"). Passed for the non-heavy case.
- AC2 (below 100.00 stays 7.50): `test/invoices.test.ts` "stores 7.50 shipping for goods of 99.99 net"; boundary tests in `test/totals.test.ts` ("free shipping from 100.00 net"). Passed.
- AC3 (draft moves across the threshold both ways): `test/free-shipping.test.ts` "drops the shipping and the total by 7.50 when the goods reach 100.00 net, and restores them when a line goes". Passed.
- AC4 (order page, HTML list and CSV show the order total): `test/free-shipping.test.ts` "shows the shipping of the rule, and the list and the CSV show the same total as the order page". Passed.
- AC5 (invoice page and printable invoice show the stored shipping): `src/invoices/pages.ts` reads `invoice.shippingCents`; `test/invoices.test.ts` "shows a Shipping row of 0.00 on a free-shipping invoice, and 7.50 on the others"; `invoice-service/test_server.py` "test_free_shipping_invoice_prints_a_shipping_row_of_zero". Passed for the invoice page and the service. The printed invoice of an older invoice in `test/free-shipping.test.ts` is checked with a substring match (see finding 4).
- AC6 (invoice made before the change still prints 7.50 with its saved totals, no `totals_differ`): `test/invoices.test.ts` "prints an invoice with stored shipping of 7.50 for goods of 100.00 or more, without a totals mismatch"; `test/invoice-shipping-migration.test.ts` "stores 750 for an invoice made before the column existed, and the column is then read back" (the 750 comes from the column default, see finding 5). Passed.
- AC7 (new invoice stores the shipping it used): `createInvoice` in `src/invoices/store.ts` inserts `totals.shippingCents`; `test/invoices.test.ts` "saves the totals with shipping". Passed.
- AC8 (payment is for the invoice total): `payInvoice` unchanged; `test/invoices.test.ts` "charges the invoice total of a free-shipping invoice, with no 7.50 added". Passed.
- AC9 (no tax on shipping; refunds never include shipping; returns print page unchanged): `totalsOf` taxes only the lines; `src/returns/**` is not in the diff; `test/returns-refund.test.ts` passed in the run. Passed.
- AC10 (README and docs/api.md): `test/docs.test.ts` "states the free shipping rule of 100.00 net in the README, and no longer the flat 7.50" and "shows the camelCase shippingCents of an invoice in the API document, consistent with its totals". Passed.
- AC11 (invoiced order shows its stored shipping on the order page, in the HTML list including its sort by total, and in the CSV): `invoiceShippingByOrder` feeds `totalsOf` in `src/orders/routes.ts` and `listOrderExport` in `src/orders/store.ts`; `test/free-shipping.test.ts` "shows the 7.50 saved with the invoice everywhere, whatever the rule says now" and "sorts the invoiced order by the 7.50 saved with its invoice, not by the rule". Passed for the order page, list and CSV; the printed-invoice part is a substring check (finding 4).

## Findings

1. **Heavy orders of 100.00 or more keep 15.00 shipping (open, decision for the approver).** The heavy rule already on main (goods over 30,000 g pay 1500) still takes precedence over the free threshold: `shippingChargeCents` returns `HEAVY_SHIPPING_CENTS` before it checks the threshold. So an order with goods of 100.00 or more that weigh more than 30 kg ships at 15.00, not 0.00. Tests pin this (`test/totals.test.ts` "charges 15.00 above 30,000 g also when the goods cost 100.00 or more"; `test/heavy-shipping.test.ts` "charges 15.00 also when the goods cost 100.00 or more"). The spec's AC1 and its Design section say shipping is 0.00 from 100.00 and do not mention the heavy rule, so the spec and the code disagree for this case. Not changed in this run: whether heavy orders should also ship free is a business decision. The approver should decide before merge, and the spec should then be corrected to match.

2. **Migration number differs from the spec (open, documentation only).** The spec names `db/migrations/017_invoice_shipping.sql`. The change uses `018_invoice_shipping.sql` because `db/migrations/017_discount_code.sql` already exists. No behaviour is affected. The spec text is stale; it is changed through zforge-intake, not here.

3. **Migration backfills stored shipping, which the spec does not mention (open, note only).** The spec describes a column with a default of 750. `018_invoice_shipping.sql` also sets each existing invoice's `shipping_cents` to its stored net less the goods of its lines. That gives 750 for an old invoice below the heavy weight and 1500 for an old heavy invoice, which is what was actually charged. It is consistent with AC6 and the stored-value rule. The spec text is stale on this point.

4. **Printed-invoice assertions are substring checks (open, test strength, nit).** In `test/free-shipping.test.ts` the printed-invoice check of the pre-change invoice uses `toContain('7.50')` and `toContain('127.50')`. "127.50" contains "7.50", so the first check does not by itself prove a Shipping row of 7.50 on the printed invoice. The order page and the list are checked exactly. A stricter check of the printed Shipping row would close this; it was not changed in this run.

5. **Migration test for the 750 case relies on the column default (open, test coverage, nit).** In `test/invoice-shipping-migration.test.ts` the 750 invoice has no order lines, so the backfill statement does not change it and the 750 comes from the default. The backfill formula is exercised only by the heavy case (1500). Coverage is adequate for the default, but not for a standard invoice's backfill path; not changed in this run.

No finding was fixed by a code change in this run, so nothing was committed here.

## Tests

`bash scripts/test.sh` (typecheck, vitest: 102 files, 1441 tests, and the invoice service pytest: 44 passed) and `npm run build` both exit 0 in `zforge-evidence/issue-99/test-output.txt` and `test-result.json`. The workflow runs them again after this run.
