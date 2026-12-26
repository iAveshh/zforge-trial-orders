# Warn about unusually large orders

## Why
A wrongly typed quantity (5,000 boxes in place of 50) looks like any other line and can be placed without anyone noticing.

## What changed
The page of a draft shows a warning above the lines table for each product whose quantity (its lines added up) is more than 10 times the largest quantity of one product on any placed or shipped order of that customer. It names the product code, the draft quantity and that largest quantity. Placing is not blocked and needs no extra step. A customer account sees the warning on its own drafts. The README states the rule. No database or JSON API change.

A comment also proposed a fixed limit of 1,000 pieces. The approved spec takes the 10 times rule alone, so the fixed limit is not built.

## How verified
The test script and the build passed, including the unit tests of the rule, the tests of the draft page and the README test. The diff was reviewed against the spec and for security. Not verified: the look of the warning in a browser.

- AC1: test/order-page-unusual.test.ts "warns about 5000 after 50, above the lines table, and the draft can still be placed" - passed
- AC2: test/order-page-unusual.test.ts "warns above 10 times only" - passed
- AC3: test/order-page-unusual.test.ts "warns about 5000 after 50, above the lines table, and the draft can still be placed" - passed
- AC4: test/order-page-unusual.test.ts "adds up the lines of one product on the draft and on an earlier order, not different products" - passed
- AC5: test/order-page-unusual.test.ts "compares a product never ordered with the largest quantity over all products" - passed
- AC6: test/order-page-unusual.test.ts "shows nothing for a customer with no placed or shipped order" - passed
- AC7: test/order-page-unusual.test.ts "ignores drafts, cancelled orders and the orders of other customers" - passed
- AC8: test/order-page-unusual.test.ts "warns about 5000 after 50, above the lines table, and the draft can still be placed" - passed
- AC9: test/order-page-unusual.test.ts "shows no warning on a placed order, however large" - passed

## Risk and rollback
A mistake that was placed raises the limit and can hide a repeat; a customer with no history gets no warning; a customer with very small earlier quantities is warned early. The draft page runs one more query. Roll back by reverting the change; there is no stored data or migration.

## Out of scope
Blocking or confirming orders, the order list, the JSON API, e-mails, invoices, the CSV download and a configurable threshold.
