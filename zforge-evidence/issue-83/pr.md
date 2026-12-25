# Say how many price lists there are on the price lists page

## Why

Sales wants to see the number of price lists at a glance (issue-83). The price lists page does not state the count today.

## What changed

Planned: `priceListsPage` in `src/price-lists/pages.ts` gets one sentence between the page heading and the table, reading "N price lists" or "1 price list" (and "0 price lists" when there are none). Tests in `test/price-list-pages.test.ts` cover zero, one and several lists. Nothing else changes.

## How verified

Not built yet. Planned: the page tests for the sentence in each case, the full test script, and the build, all run in zforge-verify.

## Risk and rollback

Low risk: a presentation-only change in one template function. Roll back by reverting the commit.

## Out of scope

Other pages, the JSON API and its documentation, the table columns, and the price list detail page.
