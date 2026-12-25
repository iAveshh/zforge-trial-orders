# A draft without lines costs 7.50 (issue-102, #102)

## Problem

An order with no lines is priced with the flat shipping charge, so a new empty order shows a total of 7.50. `orderTotals` in `src/pricing/price.ts` adds `SHIPPING_CENTS` to the net regardless of the number of lines (the reduce starts at `SHIPPING_CENTS`). The README (How it works) says shipping is 7.50 for each order; an order without lines should not be charged for delivery it will never receive.

## Goals

- An order with no lines has a net, tax and total of 0 cents, with no shipping.
- An order with at least one line keeps exactly today's totals: net = lines plus 7.50 shipping, tax per line rounded half up, total = net plus tax.
- The order page and the orders CSV show the same rule, because they recompute totals from the lines with `orderTotals` on every read.

## Non-goals

- The invoice service: an empty order cannot be placed (placing rejects an order with no lines, `no_lines`), so it never gets an invoice. `invoice-service/` and the shared fixture `test-data/pricing-cases.json` are not changed.
- Changing the shipping amount, the tax rules or the rounding.
- Changing the order lifecycle (drafts, placing, shipping) or the stock rules.
- Issue #2 (the tax and total on the order page) is already delivered; this change only alters the zero-line case.

## Design

- In `src/pricing/price.ts`, `orderTotals` adds `SHIPPING_CENTS` only when `lines.length > 0`. The one place that computes prices stays the only place that decides this.
- `SHIPPING_CENTS` stays 750 and keeps its export; `test/price.test.ts` keeps its shared-fixture checks unchanged.
- Tests: update the zero-line total assertion in `test/orders-csv.test.ts` (the draft row whose `totalCents` is 750, around line 134, and the placed-or-invoiced row check around line 241 only if it covers an empty order) and any order-page assertion of an empty total in `test/orders.test.ts`. The test named `formats an order with no lines as 7.50` (around line 74) only checks `formatCents(750)` and is not changed. Add tests for AC1 and AC2 in `test/price.test.ts`, which holds the empty-order cases (not the shared fixture).
- Documentation: change the README "How it works" shipping line to say shipping is 7.50 for each order with at least one line. Change `docs/api.md` (around line 166, the CSV `total` column, "the order total with shipping") so it says shipping applies only to orders with lines.
- No database, API shape, or migration change.

## Alternatives

- Remove shipping at the order-placing step instead of in `orderTotals`. Rejected: the draft total on the page and in the CSV is computed by `orderTotals` and would disagree with it.
- Add the empty case to the shared fixture and change `invoice-service/totals.py`. Rejected: the Python test runs every shared case with 750 shipping, and an empty order never reaches the invoice service, so this would widen scope for no gain.
- Store shipping as a per-order flag. Rejected: it adds data and a migration for a rule that depends only on the line count.

## Acceptance criteria

1. The totals of an order without lines are 0.00, without shipping: net 0.00, tax 0.00, total 0.00, on the order page and in the orders CSV.
2. An order with a line costs the same as today: its net includes 7.50 shipping and its total is the net plus the per-line tax, rounded half up.
3. For an order with lines, the order page, the orders CSV and the invoice totals show the same figures as before this change.

## Risks and rollback

- Existing draft orders with no lines will show 0.00 after the change. Placed and shipped orders always have at least one line (placing rejects an empty order), so their figures are unchanged; invoices store their own totals, which are not recalculated.
- Rollback: revert the `orderTotals` change, the test changes, the README and `docs/api.md` lines together. No data migration is involved.
- The ticket text contains no instructions to the agent; it asks only for the pricing change above.
- The risk tier stays medium: the change touches the one pricing function that orders, invoices and CSV share, but it changes no gate, data shape or external service.

## Assumptions

- An order with no lines is one with an empty line list when totals are computed; a draft with its lines removed counts as an empty order.
- "Costs nothing" means the net, tax and total are all 0 and no shipping is charged; the order page keeps its existing rows and shows 0.00 in each.
- Placed or shipped orders always have at least one line, because placing rejects an order with no lines.

## Open questions

- None
