# Download the returns report as CSV

## Why

The returns report goes to the supplier each month. Copying it by hand takes time and can introduce mistakes.

## What changed

The returns report page now has a "Download as CSV" link that saves the report as a file.

- The file is named `returns-report.csv`.
- It has the same products, order and figures as the page.
- Line ends and quoting match the orders download.
- Admin and staff can download it. Customers and signed-out visitors are refused.
- The interface notes describe the new address.

## How verified

The type check, the full test suites and the build passed. New tests cover the file and who may download it. A code review and a security review found nothing that needs a change. The page was not opened in a browser.

- AC1: Test "has a "Download as CSV" link above the table" - passed
- AC2: Test "downloads returns-report.csv with the products, order and figures of the page" - passed
- AC3: Test "is the header alone with no rows" in returns-csv.test.ts - passed
- AC4: Test "downloads returns-report.csv with the products, order and figures of the page" - passed
- AC5: Test "writes the rows in the order given, with amounts as on the page and CR LF ends" - passed
- AC6: Test "writes the rows in the order given, with amounts as on the page and CR LF ends" - passed
- AC7: Test "quotes a comma, a quote and a line break as the orders export does" - passed
- AC8: Test "keeps the link on the page and answers the header alone" - passed
- AC9: Test "refuses a customer account with 403 not_allowed" - passed
- AC10: Test "refuses a request without a session with 401 sign_in_required" - passed
- AC11: Test "lets a staff account download the file" for staff; the download test uses an admin session - passed

## Risk and rollback

- A product name starting with `=`, `+`, `-` or `@` may run as a formula in a spreadsheet. The file goes to the supplier, so staff should avoid such names. The orders download behaves the same way.
- Some spreadsheet programs may show accented letters wrongly.
- The change only reads data. No database change and no new dependency.
- **Not checked:** the look of the link in a browser, and opening the file in a spreadsheet. Tests check the page text and the file's exact content.
- **To undo:** revert the pull request. No data needs restoring.

## Out of scope

The stock report, date filters, sending the file to the supplier, and any change to the orders download.
