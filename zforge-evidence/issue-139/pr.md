# Show the orders download as a button

## Why

All orders are needed as a table for the tax adviser. The CSV download exists and opens fine, but it is an easy-to-miss text link.

## What changed

Planned, not built yet:

- The "Download CSV" link on the orders page looks like a button.
- The downloaded file stays as it is, without a byte order mark, as the product owner asked.

## How verified

Not built yet. Plan: tests for the button-styled link for admin, staff and customer pages, the stylesheet rule, the unchanged single form and button of a customer's list, and the existing tests of the file and its headers plus a check on the raw response bytes that no byte order mark leads it; then the full test script and the build.

## Risk and rollback

Low: only the look of one link changes. Rollback is a revert; no data is affected.

## Out of scope

Any change to the file, a page for the tax adviser, new columns, an xlsx file and filtering the export.
