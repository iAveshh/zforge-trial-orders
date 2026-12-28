# Show the number of customers on the customers page (issue-212, #212)

## Problem
The customers page does not say how many customers there are. People count the rows by hand. The products page already shows its number.

## Goals
- The customers page shows the number of customers above its table, for example `12 customers`.
- With exactly one customer it says `1 customer`.
- With no customers it says `0 customers`.

## Non-goals
- No change to the overview page.
- No change to the API.
- No change to the customers-per-country table or the sort by city.

## Design
Files to change:

- `src/customers/routes.ts`: in `customersPage`, add `<p class="count">N customers</p>` directly above the customer table. `N` is the length of the customer list the page already loads. Use `customer` when `N` is 1, otherwise `customers`. This follows the products page and reuses its `count` class.
- `README.md`: say that the customers page shows the number of customers.
- A new test, `test/customers-count.test.ts`, covers the acceptance criteria.

No new database query, data change or setting is needed. The page lists every customer, with no search or paging, so the list length is the total.

## Alternatives
- A separate count query, like the one for products. Not used: the page already loads every customer.
- A shared helper for both pages. Not used: it is one line, and the products page would change too.

## Acceptance criteria
1. The customers page shows the number of customers above its table, for example `12 customers`.
2. With one customer the page says `1 customer`.
3. With no customers the page says `0 customers`.
4. The page shows the same number when sorted by city.
5. The overview page and the customers API are unchanged.

## Risks and rollback
The risk is low: one line of text is added to one page. If customer search or paging is added later, the number must then come from the total, not the shown rows. To roll back, revert the change; no data is affected.

## Assumptions
- With no customers the page says `0 customers`, as the products page says `0 products`.
- Every customer record counts, including those with no orders.

## Open questions
None.
