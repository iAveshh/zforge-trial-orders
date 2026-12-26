# Round prices for display

## Why
Long prices make the products page hard to read.

## What changed
The Price column of the products page, including its search results, shows prices of 100.00 and more in whole units, rounded half up. Lower prices keep their cents. A small display function does this; the existing amount formatter is unchanged, so the Tax column, other pages and the CSV download behave as before.

## How verified
The test script (type check, application tests and invoice service tests) and the build passed on the code with the latest default branch merged in. The AI reviewer had checked all four criteria over HTTP in the running app before that merge. No visual check in a browser was made.

- AC1: test/text.test.ts "writes a list price of 100.00 and more in whole units, rounded half up"; test/products-price-display.test.ts "shows R-123450 (123450 cents) as 1235", with the R-123449 and R-10000 cases and "rounds in the search results too" - passed
- AC2: test/text.test.ts "keeps the cents of a list price below 100.00"; test/products-price-display.test.ts "shows R-9999 (9999 cents) as 99.99" and the R-29 case - passed
- AC3: test/products-price-display.test.ts "stays in the API, on the order and on the invoice" - passed
- AC4: test/products-price-display.test.ts "stays in the API, on the order and on the invoice" - passed

## Risk and rollback
The products page no longer shows the exact price of an item at 100.00 or more, so someone reading it may quote a figure that differs from the order or invoice by up to 0.50. After adding a product, the cents just typed cannot be checked on that page. Revert the pull request to roll back; no data changes.

## Out of scope
Other pages, the API, the CSV download and stored prices.
