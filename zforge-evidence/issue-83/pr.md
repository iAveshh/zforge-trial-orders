# Show the number of price lists on the price lists page

## Why

Sales wants to see how many price lists exist without counting the table by eye. The price lists page did not state the count.

## What changed

- The price lists page (`/price-lists`) now shows one sentence between the page heading and the table: "N price lists", or "1 price list" for exactly one list.
- With zero lists the sentence reads "0 price lists" and the existing "There are no price lists yet." message stays in place of the table.
- The count is the length of the same list the table is built from, so it cannot disagree with the rows.
- Tests in `test/price-list-pages.test.ts` cover the sentence position, the one and zero cases, and the count against `GET /api/price-lists` and the table rows.

No other page, route, API response or documentation file changed.

## How verified

Command run: `bash scripts/test.sh && npm run build`. Result: exit 0; 84 test files and 1287 tests passed; the build passed.

- AC1: `test/price-list-pages.test.ts` / "says how many price lists there are, between the heading and the table" - passed
- AC2: `test/price-list-pages.test.ts` / "says 1 price list, not 1 price lists, when there is one" - passed
- AC3: `test/price-list-pages.test.ts` / "says there are 0 price lists and shows no table when there are none" - passed
- AC4: `test/price-list-pages.test.ts` / "says how many price lists there are, between the heading and the table" (compares with `GET /api/price-lists`) and "counts one row in the table for each price list" - passed
- AC5: checked by reading the code: the count goes through the `html` template like the rest of the page. No test asserts escaping. - not verified by a test
- AC6: checked by reading the diff: only `src/price-lists/pages.ts` and its test file changed in code - passed

Security review: scan performed, no finding (see the evidence folder).

Not verified: a browser check of the rendered page layout. The change is a single `<p>` in the server-rendered template.

## Risk and rollback

Low risk: one template line in one function, with no schema, migration or configuration change. Rollback is reverting the commit that touches `src/price-lists/pages.ts` and its test file.

## Out of scope

- The customer, order and price list detail pages.
- The JSON API (`/api/price-lists`) and `docs/api.md`.
- The table columns, the add-a-list form and the navigation.
- Hiding the count when there are no lists; the spec flags this as a choice a reviewer may change in a comment.
