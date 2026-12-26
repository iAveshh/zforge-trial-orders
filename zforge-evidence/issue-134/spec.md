# Show the last order next to each customer (issue-134, #134)

## Problem

Sales wants to call customers who have not ordered for a while. The customers page (`/customers`) shows name, short code, email and address, but nothing about orders, so staff have to open each customer to see when they last ordered. Next month the address book of the old system arrives, about 10,000 customers, which makes opening them one by one impractical.

## Goals

- The customers page shows, for every customer, the date of their newest order with a link to that order.
- A customer without orders is clearly marked.
- The page stays usable with about 10,000 customers: reading the last orders does not add one database query per customer.

## Non-goals

- Sorting by the last order (out of scope in the ticket), and filtering by it.
- Paging or searching the customers page.
- Importing the old address book, or any order history of the old system.
- Changing the customer's own page (`/customers/:id`) or the JSON API (`GET /api/customers`).

## Design

Application web page only. No schema migration, no new dependency, no configuration change.

- **Column.** A column `Last order` is added as the last column of the customers table. Its cell holds the order's date as `YYYY-MM-DD` (the UTC day, as the other pages format dates), and the date is the link to `/orders/<id>`. A customer without orders gets the text `none`, with no link.
- **Which order.** The newest order is the one with the latest creation time (`created_at`, shown as `Created` on the customer's page); on equal times, the higher order id. This is the same order that appears first on the customer's own page. Orders of every status count, including draft and cancelled ones, because the ticket says "the newest order" without a restriction (see Open questions).
- **Reading.** One query returns the newest order (id and creation time) per customer for all customers at once, for example with `DISTINCT ON (customer_id)` over `orders`, ordered by `customer_id, created_at DESC, id DESC` so the chosen row is well defined. `orders.customer_id` has no index today and none is added on purpose: the page needs the newest order of every customer, so it reads the whole table either way. The page combines it with the customer list in memory. The query belongs with the other order reads in `src/orders/store.ts`; the page stays in `src/customers/routes.ts`.
- **Access.** Unchanged: the page stays refused for customer accounts, so no customer sees another customer's orders.

## Alternatives

- **Read each customer's orders with the existing per-customer function.** Rejected: about 10,000 queries for one page view.
- **Join the newest order into the customer list query.** Possible, but that function also serves `GET /api/customers`, whose answer should not change.
- **Store a last-order field on the customer.** Rejected: needs a migration and has to be kept up to date on every order change, for a value that can be read from the orders.
- **Count only placed and shipped orders.** May suit Sales better, but departs from the ticket's wording; left as an open question.

## Acceptance criteria

1. The customers page has a column headed `Last order`.
2. For a customer with several orders, the cell shows the creation date (`YYYY-MM-DD`, UTC) of the most recently created one (on equal creation times, the one with the higher order id), and that date links to `/orders/<id>` of that order.
3. A customer without orders shows `none` in that column, with no link.
4. An order of another customer never appears in a customer's cell.
5. A draft or cancelled order counts: when it is the customer's most recently created order, the cell shows it.
6. The last orders of all listed customers are read with a single database query: loading the page runs the same number of database queries with one customer as with several.
7. The existing columns, the order of the rows, the form to add a customer and the answer of `GET /api/customers` are unchanged.
8. A customer account is still refused the customers page.

## Risks and rollback

- **Page size.** The customers page already lists every customer on one page. With about 10,000 customers it will be long and slower to load, with or without this column. This change does not add paging; the new query reads all orders once per page view, which grows with the number of orders.
- **Imported customers.** Unless their order history is brought over too, customers from the old system show `none` even if they ordered there recently. Sales could then take an active customer for a lapsed one.
- **Draft and cancelled orders.** A recent draft or cancelled order can make a customer look active.
- **Rollback.** Revert the pull request; there is no data or schema change.

## Assumptions

- "Date of the newest order" means the day the order was created, not the day it was placed or delivered.
- Orders of every status count.
- The old system's address book brings customers only, not their orders.
- Showing the column on one unpaged page is acceptable for now.

## Open questions

- Should draft or cancelled orders be left out, so that the column shows the last real purchase?
- Will the old system's order history, or at least each customer's last order date, be brought over? If not, imported customers show `none`.
- Should the customers page get paging or search before about 10,000 customers arrive (a separate ticket)?
