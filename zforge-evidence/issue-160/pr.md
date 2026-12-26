# Round prices for display

## Why
Long prices make the products page hard to read.

## What changed
Planned: the Price column of the products page shows prices of 100.00 and more in whole units, rounded half up. Lower prices keep their cents.

## How verified
Not built yet. Plan: tests for the rounding boundaries and the products page, a check that API, order and invoice amounts are unchanged, then `bash scripts/test.sh` and `npm run build`.

## Risk and rollback
The products page shows a rounded price for items at 100.00 or more, while orders and invoices keep the exact amount. Revert the pull request to roll back; no data changes.

## Out of scope
Other pages, the API, the CSV download and stored prices.
