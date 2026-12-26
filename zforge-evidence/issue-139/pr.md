# Make the orders download a button that Excel reads correctly

## Why

All orders are needed as a table for the tax adviser. A CSV download exists, but it is an easy-to-miss text link and Excel can garble accented customer names in the file.

## What changed

Planned, not built yet:

- The "Download CSV" link on the orders page looks like a button and reads "Download CSV for Excel".
- The downloaded file starts with a UTF-8 byte order mark so Excel reads names correctly.
- The API documentation says so.

## How verified

Not built yet. Plan: tests for the page link for each role, the first bytes of the response, the unchanged rest of the file and the headers, then the full test script and the build. Opening the file in Excel itself cannot be tested here and is left to the requester.

## Risk and rollback

Low to medium: the bytes of the export change by the added mark at the start. Regional settings with a semicolon separator are not addressed. Rollback is a revert; no data is affected.

## Out of scope

A page for the tax adviser, new columns, an xlsx file and filtering the export.
