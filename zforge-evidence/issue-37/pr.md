# Import price list prices from CSV

## Why

A large price list has about 400 prices, and typing them one by one through the API is slow. Staff need to fill a price list from a file in one request.

## What changed

- New route `POST /api/price-lists/:id/import`, taking `{ "csv": "<text>" }`. The text has a header line `code,price` and then one line per product, with the price in units and at most two decimals.
- A product code may be written in double quotes to contain a comma, as spreadsheet exports write it. A doubled quote inside the quotes stands for one quote.
- Every line is checked before anything is written. A bad line gives 400 `invalid_input` with its line number, and nothing is saved. A valid file is written in one transaction and answers `{ "imported": n }`.
- Prices of the list whose products are not in the file keep their value.
- `docs/api.md` documents the route, the quoted-code rule and the error table rows that apply to it.

## How verified

Command: `bash scripts/test.sh && npm run build`. The typecheck, the test run (25 files) and the build all passed.

Review: a code review of the diff against the spec and a security review were recorded (review.md, security.md). The pre-done checkpoint was answered by the reviewer subagent with no blocking concern.

Acceptance criteria:

- AC1: test/price-lists.test.ts "sets the price of a product from the file and answers the count" - passed
- AC2: test/price-lists.test.ts "refuses an unknown code on line 3, names the line and saves nothing"; price range and bad price cases in test/price-lists-import.test.ts - passed
- AC3: test/price-lists.test.ts "keeps the price of a product that is not in the file" - passed
- AC4: test/price-lists.test.ts it.each "refuses ... with its line number and saves nothing" (bad header, wrong field count, unclosed quote, empty line, duplicate code) - passed
- AC5: test/price-lists.test.ts "answers not_found for an unknown list before reading the file" and "refuses no csv / a csv that is not text with invalid_input" - passed
- AC6: docs/api.md section and error table rows updated; the test suite passed with the new tests - passed
- AC7: test/price-lists.test.ts "reads a quoted code with a comma in it" and "reads a doubled quote inside a quoted code as one quote" - passed
- AC8: test/price-lists.test.ts "answers 200 and changes no price for a header only" - passed

Not verified: no manual check against a running server outside the test suite, and no timing test on a 400-line file (the spec's lock time estimate is not measured).

## Risk and rollback

Medium tier. The change adds one route and one module, with no migration. Reverting the change removes the route; prices already imported stay as any price change does.

## Out of scope

Uploading the file through a web page, removing prices, exporting a price list as CSV, quoting the price field, line breaks inside a quoted code, separators other than a comma, and importing customers, products or price lists.
