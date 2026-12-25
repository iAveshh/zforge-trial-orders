# Show the number of lines in the order list

## Why

Big orders take longer to pack, but in the order list they look like small ones. Staff and customers could not see how many lines an order has without opening it.

## What changed

The order list (`/orders`) has a new `Lines` column between `Delivery` and `Total`. Each row shows the number of order lines of that order, and an order with no lines shows `0`. The column appears in both the staff view and the customer view, because the list is one shared page; a customer sees the count for their own orders only.

The count is computed in the existing order list route from the lines it already loads. There is no database change, and the CSV export, the JSON API, the order page and the totals are unchanged.

## How verified

- Tests run: `bash scripts/test.sh` (typecheck, then the full test suite) and `npm run build`. Both exit 0; the full suite passes with no failing test.
- AC1: test/orders.test.ts - shows the Lines header between Delivery and Total - passed
- AC2: test/orders.test.ts - shows the number of lines, not the sum of quantities - passed
- AC3: test/orders.test.ts - shows 0 for an order with no lines - passed
- AC4: test/orders.test.ts - shows the Lines header between Delivery and Total (header and cell use class "number") - passed
- AC5: test/access-pages.test.ts - shows the orders list with no New order link and no form (customer view checks the Lines header) - passed
- AC6: the existing order list tests pass with the new column; the column-position regex in test/orders.test.ts and the sort fixture in test/sort.test.ts are updated for it - passed

Manual checks: none. Not verified: the rendered page in a browser.

## Risk and rollback

Low risk: a presentation change to one page and one route, with no schema or data change. Rollback is a revert of the commit; nothing is stored, so no data needs restoring.

## Out of scope

- The number of pieces (the sum of quantities).
- Sorting the list by the Lines column.
- The CSV export, the JSON API, the order page and the totals.
