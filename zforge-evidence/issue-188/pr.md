# Show the number of products

## Why
The products page does not say how many products there are, so nobody knows the number without counting rows.

## What changed
The products page now has a sentence between the search form and the table. Without a search it says the number of products, such as "6 products" or "1 product". With a search it says how many were found out of all of them, such as "2 of 6 products". The total is read with a small count query, only when a search is active, after the list is read. No schema, dependency, configuration or API change.

## How verified
The project test command and the build passed on the recorded run, including the new page tests; zforge runs the tests again on the final code. The diff was reviewed by reading it, with a security review. The page was not looked at in a browser.

- AC1: test/products-count.test.ts "says the number with no search" - passed
- AC2: test/products-count.test.ts "says how many were found, with those rows in the table" - passed
- AC3: test/products-count.test.ts "says 0 of the total when nothing matches" - passed
- AC4: test/products-count.test.ts "says 0 products, then uses the singular for one" - passed
- AC5: test/products-count.test.ts "says 0 products, then uses the singular for one" - passed
- AC6: test/products-count.test.ts "treats an empty q or spaces only as no search" - passed
- AC7: test/products-count.test.ts "leaves the overview and the API unchanged" - passed

## Risk and rollback
Low: a read-only addition to one page. With a search, a product added between the two reads can raise the total until the page is reloaded. Revert the change to roll back.

## Out of scope
The overview page, the JSON API and counts on other pages.
