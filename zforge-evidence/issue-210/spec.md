# Add the number of pieces to the orders export (issue-210, #210)

## Problem
The carrier asks how many pieces each order has. The orders export does not say it, so staff open each order.

## Goals
- The downloaded orders file shows the number of pieces of each order.
- The number is in a new last column named `pieces`.
- An order without lines shows `0`.
- The other columns look as before, in the same order.

## Non-goals
- No change to the orders page.
- No change to the JSON API.

## Design
Pieces are the quantities of all lines of one order, added up. Every order gets the number, whatever its status. Returns are not subtracted.

Files to change:
- `src/orders/store.ts`: add `pieces: number` to `OrderExportRow`. In `listOrderExport`, sum `quantity` over the order's lines, which are already loaded there. An order without lines gives 0. No new query and no database change.
- `src/orders/csv.ts`: add `pieces` as the last entry of `COLUMNS`, and write it as a whole number.
- `docs/api.md`: add `pieces` to the column list of `GET /api/orders.csv`, and say what it counts.

Tests, written first:
- New cases: an order with two lines (quantities 1 and 3 give `4`) and an order without lines (`0`).
- `test/orders-csv.test.ts`: update the header, the example rows, the field count (six to seven) and the expected row keys. Add `pieces` to the `exportRow` helper by hand, because its type cast hides a missing field. Make the documentation check expect `total,pieces`.
- `test/free-shipping.test.ts` and `test/heavy-shipping.test.ts`: they read the total as the last field. Make them read the `total` column instead.

## Alternatives
- Add the sum to the shared order list query. Rejected: it would also change the JSON API, which is out of scope.
- A separate database query for the sums. Rejected: the lines are already loaded for the totals.

## Acceptance criteria
1. The orders export has a new last column `pieces`, holding the sum of the quantities of the order's lines.
2. An order without lines has `0` in `pieces`.
3. The other columns, their values and their order are unchanged.

## Risks and rollback
- A program that reads the file and expects exactly six columns, or takes the last one as the total, would need a change.
- The medium tier fits: only the export changes, with no database change.
- Rollback: revert the pull request. No data is changed.

## Assumptions
- "Pieces" means ordered quantities, as the ticket says, not parcels.

## Open questions
None.
