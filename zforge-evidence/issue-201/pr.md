# Show how many pieces lie in a warehouse

## Why

To see how full a warehouse is, staff add up the quantities on its page by hand.

## What changed

Planned: the page of a warehouse will say how many pieces lie there in all, in one line between the heading and the table of products, for example "12 pieces", "1 piece" or "0 pieces". The sum comes from the same rows as the table, so there is no new query.

## How verified

Not built yet. The plan is to add tests to the warehouse page tests for a sum over several products, a sum of one, an empty warehouse, a warehouse whose quantities are all 0, and both pages after a move, and to run the test script.

## Risk and rollback

Low risk: a display-only change with no data, schema or API change. Roll back by reverting the pull request.

## Out of scope

The list of all warehouses and the API.
