# Add the number of pieces to the orders export

## Why
The carrier asks how many pieces each order has. The orders export did not say it, so staff had to open each order.

## What changed
The downloaded orders file now shows the number of pieces of each order.

- A new last column is named `pieces`.
- It adds up the quantities of all lines of the order, whatever its status.
- An order without lines shows `0`.
- The other columns, the orders page and the JSON API are unchanged.
- The API documentation describes the new column.

## How verified
A later change had moved `pieces` before the total, against the ticket. It was moved back to the end. After that, the full test script and the build command passed. Nobody opened the downloaded file by hand in this run. There is no screenshot, because no page changed.

- AC1: Test "has one row per order, newest first, with the totals" - passed
- AC2: Test "has one row per order, newest first, with the totals" - passed
- AC3: Test "writes every vector byte for byte, newest order first" - passed

## Risk and rollback
- A program that expects exactly six columns, or reads the last one as the total, needs a change.
- There is no database change and no new query.
- **Not checked:** how the carrier's or any other program reads the new file. Whoever uses such a program should check it.
- **To undo:** revert the pull request. No data needs restoring.

## Out of scope
The orders page and the JSON API. Returned pieces are not subtracted.
