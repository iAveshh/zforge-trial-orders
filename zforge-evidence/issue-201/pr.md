# Show how many pieces lie in a warehouse

## Why

To see how full a warehouse is, staff add up the quantities on its page by hand.

## What changed

The page of a warehouse now says how many pieces lie there in all, in one line between the heading and the table of products, for example "12 pieces", "1 piece" or "0 pieces". The sum comes from the same rows as the table, so there is no new query, route, migration or style. Pieces held by placed orders still lie in the warehouse until shipped, so they are counted.

## How verified

The type check, the tests, the invoice service tests and the build passed. The diff was reviewed against the spec and for security. The page was not checked by hand in a browser.

- AC1: test/warehouses-page.test.ts, "says the sum of all quantities in the table (AC1)" and "writes a large sum as plain digits (AC1)" - passed
- AC2: test/warehouses-page.test.ts, "says 1 piece for a sum of one (AC2)" - passed
- AC3: test/warehouses-page.test.ts, "says 0 pieces with no product rows and with only rows of quantity 0 (AC3)" - passed
- AC4: test/warehouses-page.test.ts, "shows the new sums of source and destination after a move (AC4)" - passed

## Risk and rollback

Low risk: a display-only change to one page, with no data, schema or API change. Roll back by reverting the pull request.

## Out of scope

The list of all warehouses, the API, and any capacity or fill level.
