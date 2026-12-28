# Download the returns report as CSV

## Why

The returns report is sent to the supplier each month. Today it is copied from the page by hand.

## What changed

Planned:

- A "Download as CSV" link on the returns report page.
- A file `returns-report.csv` with the same products, order and figures as the page.
- The same line ends and quoting as the orders export.
- Only those who may see the report can download it.

## How verified

Not built yet. The plan is to test the file's contents, order, amounts, quoting and name. Tests will also cover the link and the refusals for customers and visitors. The full test script and the build will be run.

## Risk and rollback

Low to moderate. Nothing is stored or migrated. As in the orders export, spreadsheet formulas in product names are not neutralised. Roll back by reverting.

## Out of scope

The stock report, date filters and sending the file to the supplier.
