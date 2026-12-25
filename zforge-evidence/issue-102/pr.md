# An order without lines costs nothing

## Why

An order with no lines showed a total of 7.50 because the flat shipping charge was always added. An order that has no lines will never be delivered, so it should cost 0.00.

## What changed

`orderTotals` in `src/pricing/price.ts` adds the flat shipping only when the order has at least one line. An order with no lines now has a net, tax and total of 0.00. Orders with lines keep their totals. The order page and the orders CSV both use this function, so they show the same rule. The README shipping line and the CSV `total` note in `docs/api.md` now say that shipping applies only to orders with lines. Tests cover the empty order on the page, in the CSV and in the pricing function, and an order with one line.

## How verified

Command `bash scripts/test.sh && npm run build`: passed (typecheck, the full test suite and the build).

- AC1: test/orders.test.ts, "shows 0.00 net, tax and total for a draft with no lines, with no shipping"; test/orders-csv.test.ts, "order export rows" (draft row total 0); test/price.test.ts, "charges no shipping and no tax on an order without lines" - passed
- AC2: test/price.test.ts, "adds shipping once to an order with one line" and the shared pricing cases - passed
- AC3: test/orders-csv.test.ts, "order export rows" (placed row total 1950); test/orders.test.ts, "rounds the tax half up, to the cent" - passed

Manual checks: none.

Not verified: a live check of the order page in a browser. The page output is checked by the tests only.

## Risk and rollback

Only an order with no lines changes. A draft with its lines removed now shows 0.00. Placed and shipped orders always have lines, so their figures and stored invoice totals are unchanged. Rollback: revert the `orderTotals` change, the test changes, and the README and `docs/api.md` lines together. No data migration is involved.

## Out of scope

The invoice service: an order with no lines cannot be placed, so it is never invoiced. The shipping amount, the tax rules, the rounding, the order lifecycle and the stock rules.
