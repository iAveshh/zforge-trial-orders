# Plan: free shipping over 100 (issue-99, PR #112)

Tier: medium. Spec: `zforge-evidence/issue-99/spec.md` (approved). Tests: `bash scripts/test.sh` (type check, API and page tests, invoice service tests). Build: `npm run build`. Each task ends with the test command green and its own commit. No task starts the database or a service itself: the tests read `ZFORGE_DB_URL` (and the other `ZFORGE_DB_*` variables) from the environment.

Acceptance criteria map: AC1 to Task 1 and Task 4; AC2 to Task 1; AC3 to Task 4; AC4 to Task 4; AC5 to Task 3 and Task 4; AC6 to Task 2 and Task 4; AC7 to Task 2; AC8 to Task 2; AC9 to Task 3 (returns print untouched, asserted by the existing returns tests); AC10 to Task 5; AC11 to Task 4.

## Task 1: the threshold rule in one place

Files: `src/pricing/price.ts`, `test/price.test.ts`, `test-data/pricing-cases.json`, `invoice-service/test_totals.py`.

1. Write the failing tests first in `test/price.test.ts`:
   - goods net of 9999, 10000 and 10001 cents, with tax rate 0 and with tax rate 2000: shipping is 750, 0 and 0; total is goods net plus tax plus shipping.
   - a line with `agreedPrice` (unit price from a price list; `price.ts` does not see the flag, so the test passes the agreed unit price directly) counts at its unit price.
   - run: `bash scripts/test.sh`. Expected: the new cases fail.
2. Implement in `src/pricing/price.ts`:
   - `export const FREE_SHIPPING_FROM_CENTS = 10000;`
   - `export function goodsNetCents(lines: PricedLine[]): number` (sum of `lineNetCents`, no shipping).
   - `export function shippingCents(lines: PricedLine[]): number` returns 0 when `goodsNetCents(lines) >= FREE_SHIPPING_FROM_CENTS`, else `SHIPPING_CENTS`.
   - `Totals` gains `shippingCents: number`.
   - `orderTotals` computes goods net first, then `shippingCents`, then `netCents = goods + shipping`, `taxCents` as before, `totalCents = netCents + taxCents`. The reduce no longer seeds with `SHIPPING_CENTS`.
   - Expected: the tests of this task pass.
3. Fixture: `test-data/pricing-cases.json` gets an optional `shipping_cents` on a case. The top-level `shipping_cents` stays 750. The case "largest quantity and price" (goods far above the threshold) gets `"shipping_cents": 0`, its `net_cents` becomes 1000000000000 and its `total_cents` becomes 1999900000000.
   - `src/invoices/store.ts` line 75 hard-codes `shipping_cents: SHIPPING_CENTS` in `serviceRequest`. Change it in this task to the charge the rule computed (`shippingCents(order.lines)`, passed in as a parameter from `createInvoice`), so an invoice of 100.00 or more net is not refused with `totals_differ` by `checkSameTotals`. The full `serviceRequest` change of Task 2 builds on this one. In `test/price.test.ts`, the `it.each` reads `shipping_cents` of the case, falling back to the top-level value, and passes it to the check that the computed shipping equals the expected one. In `invoice-service/test_totals.py` the case's shipping is read the same way (case value, else `SHARED["shipping_cents"]`), so the Python check matches the TypeScript one.
4. Run `bash scripts/test.sh`. Expected: passes. Any other existing test whose expected totals relied on the flat 750 for goods of 100.00 or more is fixed in this task and named in the commit message.
5. Run `npm run build`. Expected: passes.
6. Commit: `Free shipping at 100.00 net: one threshold rule in the pricing module`.

## Task 2: stored invoice shipping

Files: `db/migrations/017_invoice_shipping.sql` (new), `src/invoices/store.ts`, `src/invoices/service.ts` (type only), `test/invoices.test.ts`, `test/invoice-shipping-migration.test.ts` (new). The payment assertion goes in `test/invoices.test.ts`; `test/payments.test.ts` does not exist.

1. Write the failing tests first:
   - migration test (following the pattern of `test/returns-migration.test.ts`): a row inserted into `invoices` before 017 (no shipping column given) reads back with `shipping_cents` 750 after 017 applies.
   - invoice test: `createInvoice` on a draft-free placed order with goods of 100.00 net stores `shipping_cents` 0, `total_cents` = goods net plus tax; on goods of 99.99 stores 750.
   - payment test: `payInvoice` charges the invoice total of a free-shipping invoice (goods plus tax, no 750 added), and the payment row's `amount_cents` equals it.
   - `printableInvoice` of an invoice whose stored `shipping_cents` is 750 for goods of 100.00 or more sends 750 to the invoice service and passes the totals check (no `totals_differ`).
   - Run: `bash scripts/test.sh`. Expected: these fail.
2. Migration `db/migrations/017_invoice_shipping.sql`: `ALTER TABLE invoices ADD COLUMN shipping_cents integer NOT NULL DEFAULT 750;`
3. `src/invoices/store.ts`:
   - `Invoice` gets `shippingCents: number` (the `Totals` interface already provides it through `extends Totals`; the `COLUMNS` string adds `shipping_cents AS "shippingCents"`).
   - `serviceRequest(pool, order, shippingCents, invoice?)`: `shipping_cents` is the parameter. `createInvoice` passes `totals.shippingCents`; `printableInvoice` passes `invoice.shippingCents`.
   - `createInvoice` inserts `shipping_cents` with `totals.shippingCents`.
   - `payInvoice` is unchanged (it charges `invoice.totalCents`).
4. Run `bash scripts/test.sh`. Expected: passes.
5. Run `npm run build`. Expected: passes.
6. Commit: `Store the shipping of each invoice (migration 017)`.

## Task 3: the invoice service and the invoice page show shipping

Files: `invoice-service/test_server.py`, `src/invoices/pages.ts`, `test/invoices.test.ts` (page assertions), `src/returns/print.ts` (read only, must not change).

1. Failing tests first:
   - `invoice-service/test_server.py`: a request with `show_shipping` true and `shipping_cents` 0 prints a row "Shipping" with "0.00". (The existing test covers `show_shipping` false.)
   - `test/invoices.test.ts`: the invoice page of a free-shipping invoice shows a Shipping row with 0.00; a 750 invoice shows 7.50.
   - Run `bash scripts/test.sh`. Expected: the TypeScript page test fails. The Python test is a guard that is expected to pass already, because `render.py` (line 62) prints a Shipping row whenever `show_shipping` is true, including at 0. Record in the commit that it is a guard, not a red-to-green test.
2. `invoice-service/render.py` and `server.py` are not changed. If the Python guard test fails, fix the rendering in `render.py` only for the zero case and say so in the commit.
3. `src/invoices/pages.ts`: add a Shipping row above the net line, from `invoice.shippingCents`, formatted with `formatCents`.
4. Run `bash scripts/test.sh`. Expected: passes. The returns print test (`test/returns-print.test.ts`) still passes unchanged, which checks AC9.
5. Run `npm run build`. Expected: passes.
6. Commit: `Show the shipping on the invoice page and the printable invoice at 0.00 or 7.50`.

## Task 4: orders, draft, list, CSV and sort use the stored shipping of an invoiced order

Files: `src/pricing/price.ts`, `src/orders/store.ts`, `src/orders/routes.ts`, `src/orders/sort.ts` (no change expected; it sorts on `totals.totalCents`), `src/orders/csv.ts` (no change expected), `src/orders/pages.ts`, `test/orders-csv.test.ts`, new `test/free-shipping.test.ts`.

1. Failing tests first (new `test/free-shipping.test.ts`, using the helpers in `test/helpers/orders.ts` and `test/helpers/invoice-service.ts`):
   - draft: adding a line that takes goods to 100.00 net drops the draft's shipping to 0 and its total by 7.50; removing that line restores 7.50 (both directions, AC3).
   - order without invoice: order page shows a Shipping row (0.00 or 7.50) matching the total; the HTML list total and the CSV total equal the order total (AC4).
   - invoice made before the change: insert an order of 100.00 or more net and an invoice row with `shipping_cents` 750 (as migration 017 stores old invoices). Assert: the order page, the HTML list (including `?sort=total` order), the CSV and the printed invoice all show 7.50 shipping, and the totals equal the invoice total (AC6, AC11).
   - Run `bash scripts/test.sh`. Expected: these fail.
2. `src/pricing/price.ts`: add `totalsOf(lines: PricedLine[], invoiceShippingCents: number | null): Totals`. When `invoiceShippingCents` is null it returns `orderTotals(lines)`; otherwise shipping is the stored value, `netCents = goods + stored`, tax from the lines, total = net plus tax. This is the only place that combines stored and rule-based shipping.
3. `src/orders/store.ts`:
   - `SUMMARY` gets `LEFT JOIN invoices i ON i.order_id = o.id` and selects `i.shipping_cents AS "invoiceShippingCents"`; `OrderSummary` gets `invoiceShippingCents: number | null`. `getOrder` takes `invoiceShippingCents` from the summary and keeps its existing `invoiceId` and `invoiceNumber` fields (the invoice query stays or is replaced by the join, one of the two).
   - `listOrderExport` computes `totalCents` with `totalsOf(lines, order.invoiceShippingCents).totalCents`.
4. `src/orders/routes.ts` (line ~101, the HTML list rows) and line ~122 (order page): use `totalsOf(lines, order.invoiceShippingCents)` so the list, its sort and the order page use the same total. The sort in `src/orders/sort.ts` then needs no change.
5. `src/orders/pages.ts`: the "Net, with shipping" block gets a Shipping row above the net line from `totals.shippingCents`, showing 0.00 or 7.50.
6. `test/orders-csv.test.ts`: the test at line ~239 that uses `orderTotals(...)` for an invoiced order changes to `totalsOf(lines, invoiceShippingCents)`; the test at line ~138 keeps `orderTotals`, since that order is not invoiced.
7. Run `bash scripts/test.sh`. Expected: passes.
8. Run `npm run build`. Expected: passes.
9. Commit: `Orders and their list show the shipping saved with an invoice, and the new rule otherwise`.

## Task 5: documentation

Files: `README.md`, `docs/api.md`.

1. Failing test first: new `test/docs.test.ts` reads `README.md` and `docs/api.md` and asserts that the README contains "100.00" and no longer contains "Shipping is 7.50 for each order", and that `docs/api.md` contains `shipping_cents` in its invoice example. Run `bash scripts/test.sh`. Expected: fails.
2. `README.md`: replace "Shipping is 7.50 for each order" with the rule: goods of 100.00 or more net ship free, below that 7.50; an invoiced order keeps the shipping saved with its invoice.
3. `docs/api.md`: the order and invoice descriptions that show shipping state the rule and the stored invoice shipping. The invoice example gets a `shipping_cents` field with a value consistent with its totals.
4. Run `bash scripts/test.sh`. Expected: passes (AC10 is covered by the new doc test and by reading the diff).
5. Run `npm run build`. Expected: passes.
6. Commit: `Document the free shipping rule and the invoice shipping field`.

## Notes

- Shipping never gets tax: `lineTaxCents` is applied to lines only, so no task changes that.
- Refunds, returns and the returns print page (`src/returns/print.ts`, `show_shipping: false`) are not touched.
- Payments charge `invoice.totalCents`, so no payment code changes.
- The invoice service receives shipping per request, so it needs no new field; `invoice-service/server.py` stays as it is.
