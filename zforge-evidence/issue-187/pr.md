# Show heavy product weights in kilograms on the products page

## Why

The products page showed every weight as a number of grams, which is hard to read for heavy goods such as pallets.

## What changed

In the products table, weights of 1,000 g or more now read in kilograms with one decimal, rounded half up, and lower weights read in grams. Each value carries its unit, and the column heading is now "Weight" without "(g)". The formatting is a small pure function next to the other display formatters. The product form, the API and the stored data stay in grams.

## How verified

The unit tests of the formatter and the tests of the products page and API are part of `bash scripts/test.sh`. The full suite and `npm run build` passed on the final code.

Earlier runs of the suite in the same verification had intermittent failures in the order sorting, order CSV and shutdown timing tests, which this change does not touch. An unsteady clock on the machine is the likely cause; this was not proven.

The diff was reviewed against the spec and read for security problems. The page was not checked by eye in a browser.

- AC1: test/products-weight-display.test.ts, "shows W-900 (900 g) as 900 g" - passed
- AC2: test/products-weight-display.test.ts, "shows W-999 (999 g) as 999 g" and "shows W-1000 (1000 g) as 1.0 kg" - passed
- AC3: test/products-weight-display.test.ts, "shows W-1200 (1200 g) as 1.2 kg" - passed
- AC4: test/products-weight-display.test.ts, "shows W-1249 (1249 g) as 1.2 kg" and "shows W-1250 (1250 g) as 1.3 kg" - passed
- AC5: test/products-weight-display.test.ts, "heads the column "Weight", without a unit" - passed
- AC6: test/products-weight-display.test.ts, "keeps grams in the API" - passed
- AC7: test/products-weight-display.test.ts, "keeps the product form in grams" - passed

## Risk and rollback

Low risk: only the text of one table column changes, with no data, API or migration change. Anything that reads the weight out of the page's HTML would see the new text; nothing in the repository was found doing so. Rollback is reverting the pull request.

## Out of scope

The product form, the API, shipping calculation and the database.
