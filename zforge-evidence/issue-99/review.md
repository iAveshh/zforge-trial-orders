# Review of issue-99 (verify, second pass)

Reviewed `git diff main...HEAD` by reading it, against `zforge-evidence/issue-99/spec.md` (acceptance criteria 1 to 11), and against the specs of the changes merged since the last verification: issue-103, issue-104, issue-106, issue-89, issue-91 and issue-95.

## Findings

1. Migration number clash (earlier failure, now resolved). The recorded run failed with "Two migrations have the number 017", because `db/migrations/017_discount_code.sql` already exists. Resolved in commit d8a0fbc, which names the invoice shipping migration `db/migrations/018_invoice_shipping.sql`. The current recorded `test-result.json` has exit code 0 and `test-output.txt` shows 92 test files and 1347 tests passing, then `npm run build` exit 0.

2. Spec names a different migration number (open, not fixed here). `zforge-evidence/issue-99/spec.md`, Design, names `db/migrations/017_invoice_shipping.sql`. The code uses 018, because 017 is taken. The spec is a human-approved document, so it is not edited in this run. The behaviour is unaffected. Open: the approver should correct the spec, or accept 018 as the number.

## Clashes with the changes merged since the last verification

- issue-89 (status filter), issue-91 (paging) and issue-95 (status counts): all on `GET /orders` in `src/orders/routes.ts`, and already present on this branch. This change only replaces the order total with `totalsOf(lines, storedShippingOrNull)` in the row builder. The counts still use `listOrders` before the filter, the paging slices after `sortOrders`, and the `total` sort uses the same total as the displayed one. No clash found. The issue-91 non-goal "no change to the order totals" concerns paging only, not the shipping rule, so no contradiction.
- issue-104 (csv-stringify): `src/orders/csv.ts` is not changed by this branch; `listOrderExport` in `src/orders/store.ts` now feeds it the stored-shipping total. No name or number clash.
- issue-103 (pino) and issue-106 (`shortCode` removed): no shared names, no shipping rule, no layout conflict.

## Spec compliance

- AC1 and AC2: `shippingChargeCents` and `FREE_SHIPPING_FROM_CENTS = 10000` in `src/pricing/totals.ts` and `src/pricing/price.ts`; inclusive threshold; boundary tests at 9999, 10000 and 10001 in `test/totals.test.ts`.
- AC3: `test/free-shipping.test.ts` draft test in both directions.
- AC4: order page Shipping row (`src/orders/pages.ts`); HTML list and CSV totals through `totalsOf` (`src/orders/routes.ts`, `src/orders/store.ts`).
- AC5 and AC6: invoice page Shipping row (`src/invoices/pages.ts`); `printableInvoice` passes the stored `shipping_cents` (`src/invoices/store.ts`); invoice service test `show_shipping` with 0 in `invoice-service/test_server.py`.
- AC7 and AC8: `createInvoice` stores `totals.shippingCents`; `payInvoice` unchanged and charges `invoice.totalCents`.
- AC9: shipping has no tax (`lineTaxCents` only over lines); no returns code in the diff.
- AC10: `README.md` and `docs/api.md` updated; `test/docs.test.ts` checks them.
- AC11: `invoiceShippingByOrder` feeds the order page, the HTML list (including its sort by total) and the CSV. `invoices.order_id` is UNIQUE (`db/migrations/003_invoicing.sql`), so one stored shipping per order is correct.

## Code quality

- No dead code in the diff. The old `orderTotals` seed of shipping into the net is replaced by `goodsNetCents` plus the shipping charge.
- Edge cases: an order without lines has shipping 0; an invoiced order with no stored row uses the rule; the migration default 750 keeps existing invoices exact.
- No unrelated changes found in the source. The evidence files in the diff are the workflow's own records.
- `test-data/pricing-cases.json`: the "largest quantity and price" expectation changes to shipping 0, because the goods reach the threshold. The change is correct.

Result: no defect found in the code. One open item (finding 2), for the approver.
