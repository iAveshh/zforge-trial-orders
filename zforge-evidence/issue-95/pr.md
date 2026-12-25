# Show how many orders are in each status

## Why

At the morning meeting somebody counts the orders in the order list by hand. The list should show the count per status above the table.

## What changed

Planned: a count of orders per status, computed from the same list the page already loads, rendered as one sentence above the table, with a zero count for statuses without orders. No schema, route or dependency change.

## How verified

Not built yet. Planned: tests for the counts (including a zero count and a sort that does not change them), the existing orders tests, `bash scripts/test.sh`, and `npm run build`.

## Risk and rollback

Low risk: the change adds one line of text to the orders list page. Rollback is a revert of the commit; no data or schema changes.

## Out of scope

The overview page, the CSV export and the JSON API are not changed.
