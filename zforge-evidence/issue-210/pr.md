# Add the number of pieces to the orders export

## Why
The carrier asks how many pieces each order has. Today staff open each order to find out.

## What changed
Planned: the orders export gets a new last column, `pieces`. It adds up the quantities of the order's lines, and shows 0 for an order without lines. The API documentation is updated.

## How verified
Not built yet. The plan is to write tests first for an order with lines and one without, then run the full test script and the build.

## Risk and rollback
A program that expects exactly six columns would need a change. To roll back, revert the pull request; no data is changed.

## Out of scope
The orders page and the JSON API.
