# Sort customers by city

## Why

For a sales trip the customers of one area are needed together, and the customers page could only be read by name.

## What changed

The customers page has a City column after Address. Its title links to the list sorted by city, ignoring letter case, and then by name. Without that choice, or with any other sort value, the page stays sorted by name. The API is unchanged. The count of customers per country, added to the same page on the main branch, is kept and does not depend on the chosen order.

## How verified

The type check, the whole test suite (`bash scripts/test.sh`) and `npm run build` passed on the merged code. The diff was reviewed against the spec and checked for security. Not verified: the merged page was not looked at in a browser, including on a narrow screen.

- AC1: test/customers-sort.test.ts, "lists by city ignoring letter case, then by name" (store and page) - passed
- AC2: test/customers-sort.test.ts, "lists by city ignoring letter case, then by name" (same city in different letter case) - passed
- AC3: test/customers-sort.test.ts, "links the City title and shows each city on" both orders, and test/customer-page.test.ts, "shows the header cells Name, Short, Email, Address, City, Last order in that order" - passed
- AC4: test/customers-sort.test.ts, "lists by name without a sort" - passed
- AC5: test/customers-sort.test.ts, "lists by name for" each empty, unknown or repeated sort - passed
- AC6: test/customers-sort.test.ts, "keeps the order and the keys of the API, also with sort=city" - passed

## Risk and rollback

Low: a display change with no schema or data change. The table is one column wider, and the city shows in both Address and City. City spellings that differ in more than letter case sort as different cities. Revert the pull request to roll back.

## Out of scope

The API, sorting by other columns, descending order and filtering by city.
