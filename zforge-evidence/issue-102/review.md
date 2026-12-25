# Review

Reviewed the diff against origin/main (src/pricing/price.ts, src/pricing/totals.ts, README.md, docs/api.md, test/totals.test.ts, test/orders.test.ts, test/orders-csv.test.ts) against spec.md, plan.md and the test output recorded for this change.

## Spec compliance

- AC1 (order without lines: 0.00 net, tax and total, no shipping, on the order page and in the CSV): covered by `shows 0.00 net, tax and total for a draft with no lines, with no shipping` (test/orders.test.ts), `charges no shipping and no tax on an order without lines` (test/totals.test.ts) and `writes each total with shipping, and the invoice total for an invoiced order` (test/orders-csv.test.ts, draft row 0.00). Result: passed.
- AC2 (order with a line keeps today's totals, shipping added once): covered by `adds shipping once to an order with one line` (test/totals.test.ts), the shared-fixture cases in test/totals.test.ts, and the placed-order total of 1950 in `has one row per order, newest first, with the totals` (test/orders-csv.test.ts). Result: passed.
- AC3 (orders with lines show the same figures on the order page, CSV and invoice): existing tests in test/orders.test.ts (`rounds the tax half up, to the cent`), test/orders-csv.test.ts and test/invoices.test.ts are unchanged apart from the zero-line expectations, and they pass. Result: passed.

Deviations from the spec and plan (placement only, behaviour is as specified):
- The spec and plan name src/pricing/price.ts for the `orderTotals` change. The function lives in src/pricing/totals.ts, and that file is the one changed. price.ts only gained a comment on SHIPPING_CENTS, which keeps its value and export.
- The plan named test/price.test.ts for the new AC1 and AC2 unit tests. They were added to test/totals.test.ts, next to the `orderTotals` tests. The shared fixture and test/price.test.ts are unchanged.

Test run: the configured command (`bash scripts/test.sh`) was rerun during this review: typecheck passed, 86 test files and 1309 tests passed, and the second suite reported 43 passed. The build (`npm run build`) passed in the recorded run.

## Correctness

- `orderTotals` in src/pricing/totals.ts is the one place that adds shipping. `shipping = lines.length > 0 ? SHIPPING_CENTS : 0` starts the net reduce; the tax reduce is untouched, so rounding is unchanged.
- The order page and the CSV recompute totals with `orderTotals` on every read, so both show the same rule.
- An order without lines cannot be placed (`no_lines`), so it never reaches the invoice service.

## Code quality

- Minimal change: one conditional, two comment updates, two doc lines and test updates. No dead code, no unrelated changes. package.json and lock files are not changed.

## Findings

- Open, not fixed (nit, no effect today): src/invoices/store.ts line 76 still sends `SHIPPING_CENTS` to the invoice service unconditionally (`shipping_cents: SHIPPING_CENTS`). It is unreachable: placing rejects an order with no lines (`no_lines`, src/orders/store.ts:209), and no route deletes order lines (lines are only inserted), so a placed order always has at least one line. If that ever changed and an empty order were invoiced, the invoice would carry 750 shipping. Left for the human to decide.
