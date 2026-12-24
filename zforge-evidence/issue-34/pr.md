# Customer prices: price lists (issue-34)

## Why

Agreed prices are kept in a spreadsheet that only one person has. This change puts price lists into the application, so the agreed prices can be kept and read there.

## What changed

Planned: two tables for price lists and their prices, a nullable price list on customers, with list names unique regardless of case (a taken name gives a `name_taken` error), four calls (add a list, list them, set a product price on a list, give a customer a list) and their tests, and the `docs/api.md` section for them, including the new error code. Order prices are not changed.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh` and `npm run build`, to check each acceptance criterion in the tests (including the duplicate-name refusal), and to check `docs/api.md` against the calls.

## Risk and rollback

The schema change adds one nullable column and two new tables; existing rows and calls are not changed. Rollback: drop the new column and the two tables.

## Out of scope

Using the price lists on orders, quotes or invoices; editing or deleting a list; removing a single price from a list; importing the spreadsheet.
