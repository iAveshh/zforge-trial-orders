# Show the number of products on the products page

## Why
The products page listed the products but did not say how many there are, so nobody could tell without counting rows.

## What changed
The products page now has one sentence between the search form and the table. Without a search it reads like "6 products" (or "1 product"). With a search it says how many were found out of all products, like "2 of 6 products". The noun agrees with the total. A small count query provides the total when a search is active. There is no schema, dependency or configuration change.

## How verified
The project test command (type check, app tests, invoice service tests) and the build passed, including the new page tests. The diff was read for correctness and security.

- AC1: test/products-count.test.ts, "says the number with no search (AC1)" - passed
- AC2: test/products-count.test.ts, "says how many were found, with those rows in the table (AC2)" - passed
- AC3: test/products-count.test.ts, "says 0 of the total when nothing matches (AC3)" - passed
- AC4: test/products-count.test.ts, "says 0 products, then uses the singular for one (AC4, AC5)" - passed
- AC5: test/products-count.test.ts, "says 0 products, then uses the singular for one (AC4, AC5)" - passed
- AC6: test/products-count.test.ts, "treats an empty q or spaces only as no search (AC6)" - passed
- AC7: test/products-count.test.ts, "leaves the overview and the API unchanged (AC7)" - passed

Not verified: the page was not viewed in a running browser. The case of a product added between the two reads is covered by reading the code only.

## Risk and rollback
Low: a read-only addition to one page, with no migration. With a search, a product added between the two reads can make the total briefly higher than the list reflects. Revert the change to roll back.

## Out of scope
The overview page, the JSON API, and counts, paging or filters elsewhere.
