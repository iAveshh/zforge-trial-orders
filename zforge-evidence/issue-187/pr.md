# Show the weight in kilograms (issue-187)

## Why

The products page shows every weight in grams, which is hard to read for heavy goods such as pallets.

## What changed

Planned: in the products table, weights of 1,000 g or more are shown in kilograms with one decimal (rounded half up) and lower weights in grams, each with its unit. The column heading becomes "Weight". The API, the stored data and the product form stay in grams.

## How verified

Not built yet. Plan: unit tests of the weight formatting at 0, 999, 1000, 1249 and 1250 grams, a test of the products page and of the API response, all run with `bash scripts/test.sh`. The change is text in one table cell and heading, so no screenshot is planned.

## Risk and rollback

Low risk: only the display of one column changes. Rollback is reverting the pull request.

## Out of scope

The product form, the API, shipping calculation and the database.
