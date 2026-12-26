# Show the orders download as a button

## Why

All orders are needed as a table for the tax adviser. The CSV download already exists and was reported to open fine in Excel, but it was an easy-to-miss text link.

## What changed

- The "Download CSV" link on the orders page now looks like a button. It is still a link with the same text and target, for admin, staff and customer accounts.
- The downloaded file is unchanged, without a byte order mark, as the product owner asked.
- Tests were added for the button look, the raw first bytes of the file and the export ignoring the list page.

## How verified

The full test script and the build passed.

- AC1: test/orders-download-button.test.ts, "shows one Download CSV link with the button class to every role (criterion 1)" - passed
- AC2: test/orders-download-button.test.ts, "gives that class a border, padding and a background (criterion 2)" - passed
- AC3: test/access-pages.test.ts, "shows the orders list with no New order link and no form" (it asserts exactly one search form and one button) - passed
- AC4: test/orders-csv.test.ts, "has the header, CRLF line endings and six fields on every row"; test/orders-paging.test.ts, "lists all 120 orders in the API and in the CSV"; test/orders-status-filter.test.ts, "GET /api/orders.csv returns every order, with and without status=placed, the same body"; test/orders.test.ts, "leaves the API list and the CSV export whole under a customer search" - passed
- AC5: test/access-ownership.test.ts, "lists only its own orders in the API, and its own orders only in the CSV (criterion 4)" - passed
- AC6: test/orders-csv.test.ts, "is sent as an attachment named orders.csv" - passed
- AC7: test/orders-csv.test.ts, "starts with the header in its raw bytes, with no byte order mark" - passed

Not verified: the look of the button in a real browser, and opening the file in Excel.

## Risk and rollback

- Low: only the look of one link changes. Rollback is a revert; no data is affected.
- The control is a link, so it is activated with Enter and not with the space bar.
- Not changed by this work, but relevant when the file is opened in a spreadsheet: a customer name that begins with a formula character such as "=" is written to the file as it is and may be evaluated.

## Out of scope

Any change to the file, a page for the tax adviser, new columns, an xlsx file and filtering the export.
