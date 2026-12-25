# Say how many price lists there are on the price lists page

## Why

Sales wants to see the number of price lists at a glance. The price lists page (`/price-lists`) listed the lists but never stated how many there were, so the count had to be made by eye.

## What changed

- The price lists page now shows one sentence between its heading and its table: "N price lists", or "1 price list" for exactly one list.
- With zero lists the sentence reads "0 price lists" and the existing "There are no price lists yet." message stays in place of the table.
- The count is the same list the table is built from, so the two cannot disagree.
- Tests cover the position of the sentence, the one and zero cases, and the agreement of the count with the table rows and with `GET /api/price-lists`.

No other page, API route or documentation file changed.

## How verified

- Automated tests: the full test script ran and passed (typecheck, then the whole suite), and the TypeScript build passed. Result recorded in `test-result.json`.
- Manual check: read the change to the page template and the `html` helper to confirm the count is escaped like the rest of the page.
- Not verified: the page was not checked in a browser by hand; the checks above are tests and reading.

- AC1: test/price-list-pages.test.ts "price list count" > "says how many price lists there are, between the heading and the table" - passed
- AC2: test/price-list-pages.test.ts "price list count with zero or one list" > "says 1 price list, not 1 price lists, when there is one" - passed
- AC3: test/price-list-pages.test.ts "price list count with zero or one list" > "says there are 0 price lists and shows no table when there are none" - passed
- AC4: test/price-list-pages.test.ts "price list count" > "says how many price lists there are, between the heading and the table" and "counts one row in the table for each price list" - passed
- AC5: manual check: the count is interpolated through the `html` template in `priceListsPage` (src/price-lists/pages.ts) - passed
- AC6: manual check: the change touches only src/price-lists/pages.ts and test/price-list-pages.test.ts - passed

## Risk and rollback

- Low risk. The change is a presentation-only sentence in one template function, with no schema, migration or configuration change.
- Rollback: revert the commit that touches src/price-lists/pages.ts and test/price-list-pages.test.ts.
- Open question for the requester: whether "0 price lists" should show with zero lists or be hidden there. This is a one-line change if they prefer to hide it.

## Out of scope

- The customer, order and detail pages.
- The JSON API and docs/api.md.
- The table columns, the add-a-list form and the price list detail page.
- Any count in the navigation or in other pages.
