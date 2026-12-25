# A draft without lines costs 0.00

## Why

An order with no lines was priced with the flat 7.50 shipping charge, so a new empty order showed a total of 7.50. An order with no lines will never be delivered, so it should not be charged for delivery.

## What changed

- `orderTotals` in `src/pricing/totals.ts` adds the shipping charge only when the order has at least one line. An order without lines has a net, tax and total of 0.
- The order page and the orders CSV both recompute totals with `orderTotals`, so both show the new rule. Orders with lines are unchanged.
- The README (How it works) and `docs/api.md` (the CSV `total` column) now say that shipping applies only to orders with at least one line.
- Tests: the zero-line expectations in `test/orders-csv.test.ts` now expect 0, a page test for an empty draft is in `test/orders.test.ts`, and unit tests for the no-line and one-line cases are in `test/totals.test.ts`.

## How verified

- `bash scripts/test.sh` (typecheck, the vitest suite and the invoice service tests): passed.
- `npm run build`: passed.
- AC1: test/orders.test.ts - shows 0.00 net, tax and total for a draft with no lines, with no shipping - passed
- AC1: test/totals.test.ts - charges no shipping and no tax on an order without lines - passed
- AC1: test/orders-csv.test.ts - writes each total with shipping, and the invoice total for an invoiced order (the draft row is 0.00) - passed
- AC2: test/totals.test.ts - adds shipping once to an order with one line - passed
- AC2: test/orders-csv.test.ts - has one row per order, newest first, with the totals (the placed order is 1950) - passed
- AC3: test/orders.test.ts - rounds the tax half up, to the cent; test/invoices.test.ts (existing tests, unchanged) - passed

Not verified: no manual check in a browser or against a live database with existing draft orders. The page and CSV behaviour is covered by the automated tests above.

## Risk and rollback

- Existing draft orders with no lines will show 0.00 after this change. Placed and shipped orders always have lines, so their figures do not change. Invoices store their own totals and are not recalculated.
- Rollback: revert the `orderTotals` change, the test changes, and the README and `docs/api.md` lines together. No data migration is involved.
- Open note: the invoice store still sends the shipping constant to the invoice service unconditionally. This is unreachable today because an order without lines cannot be placed or invoiced.

## Out of scope

- The invoice service and the shared pricing fixture (`test-data/pricing-cases.json`).
- Changing the shipping amount, tax rules, rounding, the order lifecycle or stock rules.
