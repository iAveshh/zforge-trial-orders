# Review of issue-102 (A draft without lines costs 7.50)

Reviewed: `git diff main...HEAD` against `zforge-evidence/issue-102/spec.md` and the ticket. Changed code: `src/pricing/totals.ts` (orderTotals adds shipping only when `lines.length > 0`), `src/pricing/price.ts` (comment only), tests in `test/orders.test.ts`, `test/orders-csv.test.ts`, `test/totals.test.ts`, and the docs lines in `README.md` and `docs/api.md`.

## Spec compliance

- AC1 (zero-line order totals 0.00, no shipping, on the page and in the CSV): met. `orderTotals([])` returns 0/0/0 (test/totals.test.ts, "charges no shipping and no tax on an order without lines"). The order page shows 0.00 for net, tax and total (test/orders.test.ts, "shows 0.00 net, tax and total for a draft with no lines, with no shipping"). The CSV draft row is 0 (test/orders-csv.test.ts, "writes each total with shipping, and the invoice total for an invoiced order").
- AC2 (order with a line unchanged): met. One line of 1000 at 20% gives net 1750, tax 200, total 1950 (test/totals.test.ts, "adds shipping once to an order with one line"; test/orders-csv.test.ts placed row 1950).
- AC3 (order page, CSV and invoice figures for lined orders unchanged): met. The only pricing change is the empty-line branch. `src/invoices/store.ts:76` still writes `SHIPPING_CENTS` for invoices, and invoices exist only for placed orders, which always have lines.

## Findings

1. Nit, open, not fixed. The spec's Design says to add the AC1 and AC2 tests in `test/price.test.ts`. They were added in `test/totals.test.ts` instead. The behaviour is covered; only the file differs from the plan. Left as is because moving the tests changes nothing that is checked.
2. Note, open, not fixed. `src/invoices/store.ts:76` sends the shipping constant to the invoice service unconditionally. This cannot be reached today because an order with no lines cannot be placed or invoiced. The spec puts the invoice service out of scope, so no change is made.

## Clashes with issue-96 (merged since the last verification)

Read: `zforge-evidence/issue-96/spec.md`. It adds the optional discount code (migration `017_discount_code.sql`, a `discountCode` field, and a row on the order page). Checked for clashes:
- Names and numbers: no clash. issue-102 adds no migration, and no field name is shared.
- Rules: no contradiction. issue-96 says "no change to prices, totals"; issue-102 changes totals only for orders with no lines, which issue-96 does not touch.
- Layout: no clash. The order-page test for the empty draft (`0.00` in net, tax and total) still passes with the code row added, and the full suite passed (1309 tests).

## Result

No defect found in the change. Tests and build pass (see test-output.txt). Two open notes, both listed above.
