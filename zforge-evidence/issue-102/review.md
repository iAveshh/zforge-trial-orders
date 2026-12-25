# Review

Reviewed the diff against origin/main (src/pricing/price.ts, README.md, docs/api.md, test/price.test.ts, test/orders.test.ts, test/orders-csv.test.ts) against spec.md.

## Spec compliance

- AC1 (zero-line order is 0.00 net, tax and total, no shipping, on the order page and in the CSV): covered by `shows 0.00 net, tax and total for a draft with no lines, with no shipping` (test/orders.test.ts), the draft row in test/orders-csv.test.ts (totalCents 0), and `charges no shipping and no tax on an order without lines` (test/price.test.ts). Result: passed.
- AC2 (an order with a line keeps today's totals, shipping included once): covered by `adds shipping once to an order with one line` (test/price.test.ts), the shared-fixture cases in test/price.test.ts, and the placed-order check in test/orders-csv.test.ts (1950). Result: passed.
- AC3 (orders with lines show the same figures on the order page, CSV and invoice): existing tests in test/orders.test.ts, test/orders-csv.test.ts and test/invoices.test.ts unchanged and passing. Result: passed.

## Correctness

- `orderTotals` is the only place that adds shipping; the invoice store (src/invoices/store.ts) reuses it. An order without lines cannot be placed (`no_lines`), so it never reaches the invoice service and the invoice service is unchanged.
- Rounding and tax are unchanged: the tax reduce is untouched.

## Code quality

- Change is minimal: one conditional, two comments, documentation lines. No dead code, no unrelated changes. package.json and lock files are not changed.

## Findings

- None open. No findings were fixed in this run.
