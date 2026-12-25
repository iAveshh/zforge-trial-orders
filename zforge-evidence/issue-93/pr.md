# Show the invoice state in the order list

## Why

Staff and customers cannot see which orders are paid without opening each order. The order list should show the invoice state.

## What changed

Planned: the order list at `/orders` gets an `Invoice` column showing `none`, `open` or `paid` for each order, read from the stored invoice. The JSON API and the CSV export keep their fields. The change is not built yet.

## How verified

Not built yet. The plan is to add page and store tests for the three states, the column header, the unchanged columns and sort links, and the unchanged JSON and CSV output, then run `bash scripts/test.sh` and `npm run build`.

## Risk and rollback

Low risk: the change adds one field to the order summary query and one column to the list page. Rollback is reverting the commit; there is no schema change.

## Out of scope

- The invoice number.
- The JSON API and the CSV export.
- Filtering or sorting by invoice state.
