# Sort customers by city (issue-195, #195)

## Problem

For a sales trip the customers of one area are needed together. The customers page (`/customers`) is always sorted by name, so customers of the same city are spread over the whole list.

## Goals

- The customers page can be sorted by city.
- Without that choice the page stays sorted by name, as today.

## Non-goals

- The API: `GET /api/customers` keeps its order and shape and ignores `sort`.
- Sorting by any other column, a descending order, or a city filter.
- A link on the Name title or a separate "sort by name" control; the Customers link in the navigation already leads to the name order.
- A database migration or index.

## Design

- **Column.** The customers table has no City column today (the city is only part of the Address cell). Add a City column directly after Address. Its title is a link to `/customers?sort=city`; its cells show the customer's city, escaped like every other value. The Address cell is unchanged and still includes the city. The title is the same link on both orders.
- **Parsing.** The `GET /customers` route reads the query string the way `parseSort` in `src/orders/sort.ts` does: exactly one `sort` value equal to `city` sorts by city. No value, an empty value, any other value or a repeated `sort` means the name order.
- **Order.** `listCustomers` in `src/customers/store.ts` gets an optional sort argument that defaults to name. The name order stays `ORDER BY name, id`. The city order is `ORDER BY lower(city), name, id`, so letter case does not split one city into two groups. The `ORDER BY` text is chosen from fixed strings in the code, never built from the query.
- **Other callers.** The API, the new-order page and the seed call `listCustomers` without the argument and are unaffected.
- **Tests.** The header test in `test/customer-page.test.ts` reads only titles without markup, so it would not see a linked City title; update it to list Name, Short, Email, Address, City, Last order. Add tests for the acceptance criteria.

## Alternatives

- Make the Address title the link: no new column, but a title "Address" that sorts by city is unclear, and the ticket speaks of sorting by city.
- Sort the rows in the route, as the orders page does: possible, but the customers list is already ordered in SQL and is not combined with computed values.
- Order by plain `city`: whether differently cased spellings stay together would depend on the database collation.

## Acceptance criteria

1. `/customers?sort=city` lists the customers by city from A to Z, ignoring letter case (for example "bristol" comes between "Ashford" and "Cardiff").
2. On `/customers?sort=city`, customers of the same city (also when spelled with different letter case) are listed by name, in the same name order as the default page.
3. The customers page has a City column after Address; its title is a link to `/customers?sort=city` and each row shows the customer's city.
4. `/customers` without `sort` lists the customers by name, in the same order as today.
5. `/customers` with an empty, unknown or repeated `sort` answers 200 with the name order.
6. `GET /api/customers` returns the same order and keys as today, also with `?sort=city`.

## Risks and rollback

- Low risk: a read-only display change with no schema or data change.
- The wider table has one more column, and the city appears twice in a row (Address and City).
- City spellings that differ in more than letter case (for example "St Ives" and "St. Ives") are sorted as different cities.
- Rollback: revert the pull request; nothing else needs to be undone.

## Assumptions

- "The column title" means the title of a City column. No such column exists on the customers page, so it is added. If another title was meant (for example Address), say so with `/zforge revise` before approving.
- "From A to Z" ignores letter case.

## Open questions

None.
