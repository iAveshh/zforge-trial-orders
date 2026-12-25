# Show the number of lines in the order list

## Why

Big orders take longer to pack, but in the order list they look like small ones. The list should show how many lines each order has.

## What changed

Planned: a `Lines` column in the order list, with the number of order lines of each order (0 when an order has none). The count is computed in the existing order list route from the lines it already loads. No database change.

## How verified

Not built yet. Plan: tests for the list page showing the count above one and the zero case, and the existing order list tests must still pass.

## Risk and rollback

Low risk: presentation-only change to one page and one route. Rollback by reverting the commit; nothing is stored.

## Out of scope

- The number of pieces.
- Sorting by the Lines column.
- The CSV export, the order page and totals.
