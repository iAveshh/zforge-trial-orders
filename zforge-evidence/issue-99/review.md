# Review of issue-99 (free shipping on goods of 100.00 or more)

Reviewed: `git diff main...HEAD` (src, tests, docs, README, migration, invoice-service tests, test-data) against the spec (`zforge-evidence/issue-99/spec.md`), the plan and the review rules. Also checked against the other merged ticket, issue-105 (`zforge-evidence/issue-105/spec.md`), for clashes.

## Spec compliance

- AC1 and AC2 (threshold at 100.00 inclusive, 7.50 below): `FREE_SHIPPING_FROM_CENTS` and `shippingChargeCents` in `src/pricing/totals.ts`; boundary tests at 9999, 10000 and 10001 cents with and without tax in `test/totals.test.ts`. Met.
- AC3 (draft moves across the threshold both ways): `test/free-shipping.test.ts`, first test. Met.
- AC4 (order page, HTML list and CSV show the order total): `totalsOf` is used by the order page, `listOrderExport` (CSV) and the list rows in `src/orders/routes.ts`. Met.
- AC5 and AC6 (invoice page and printable invoice show stored shipping; old invoices still print 7.50 without `totals_differ`): `src/invoices/pages.ts` shows the stored shipping; `printableInvoice` passes `invoice.shippingCents`; migration default 750 with `test/invoice-shipping-migration.test.ts`. Met.
- AC7 (new invoice stores the shipping it used): `createInvoice` stores `totals.shippingCents`; `test/invoices.test.ts` "invoice shipping". Met.
- AC8 (payment is for the invoice total): `payInvoice` is unchanged; test "charges the invoice total of a free-shipping invoice". Met.
- AC9 (no tax on shipping; returns unchanged): `totalsOf` keeps tax per line only; `src/returns/**` is not in the diff. Met.
- AC10 (README and docs/api.md): README line and `docs/api.md` rule, threshold and `shippingCents` example; `test/docs.test.ts`. Met.
- AC11 (invoiced order shows stored shipping in the order page, HTML list including sort by total, and CSV): `invoiceShippingByOrder` feeds `totalsOf` in the list rows, the sort (sorted from those rows) and `listOrderExport`. Met.

## Findings

1. **Migration number differs from the spec** (open, documentation only). The spec (Design, Risks, and Acceptance) names `db/migrations/017_invoice_shipping.sql`. The change uses `018_invoice_shipping.sql` because `017_discount_code.sql` already exists on main. The code, the migration test and `pr.md` all use 018 and `pr.md` states the reason. The spec file was not changed by this run (specs are changed through zforge-intake). Risk: none to behaviour; the number is only a label. The approver should know the spec's number is stale.

2. **Clash check with issue-105** (no clash found). issue-105 is merged into this branch: `cancelOrder` in `src/orders/store.ts` (line 239) refuses staff on a placed order with 403 `not_allowed`, and the order page passes `mayCancelPlaced` to `orderPage`. This change adds one `<dt>Shipping</dt>` row above "Net, with shipping" in the order page summary and leaves `actions()` and the cancel rule as they are. Both changes coexist. The count of summary rows in `test/orders.test.ts` went from 3 to 4 for the new Shipping row; that test's regex is also updated. No shared name or number clashes (issue-105 uses no migration number and no shipping names).

3. **Changed shared test expectation** (intended). `test-data/pricing-cases.json`, case "largest quantity and price", now expects shipping 0 because its goods are far above 100.00. The invoice service test `test_totals.py` reads the per-case `shipping_cents` with the old value as the default. Intended by the rule; the Python and TypeScript totals agree on the case (test output: pytest 44 passed).

4. **Edge case: empty draft.** An order without lines has shipping 0.00, as before (`shippingChargeCents` returns 0 for no lines). The order page now shows "Shipping 0.00" on an empty draft where it previously showed only the net; consistent with the spec's "an order without lines costs 0.00". No change needed.

No open correctness defects found in the diff. No finding was fixed by a code change in this run, so nothing was committed here.

## Tests

`scripts/test.sh` (typecheck, 101 files, 1430 tests) and `npm run build` both exit 0 in `test-output.txt` and `test-result.json`. Not re-run by this stage.
