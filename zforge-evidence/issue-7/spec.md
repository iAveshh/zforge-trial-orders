# Add a page for each customer with their orders (issue-7, #7)

## Problem

To see what a customer ordered, staff search the order list by eye. There is no page for one customer, so the customer's details and orders are spread over the customers list and the orders list.

## Goals

- A page at `/customers/:id` shows the customer's name, email, address and orders, newest first.
- Each order on that page links to the order's page (`/orders/:id`).
- The customer names on the customers list (`/customers`) link to the customer's page.
- A customer without orders sees a sentence saying so.
- An unknown customer id gets the normal "not found" page.

## Non-goals

- Changing a customer (editing or deleting). The ticket puts this out of scope.
- A JSON API for one customer. Only the HTML page is added; `/api/customers` is unchanged.
- Changes to the order list (`/orders`), order pages, invoices or products.
- Paging or filtering the customer's orders.

## Design

Repository type: TypeScript server application (plain `node:http` router in `src/http/router.ts`, server-rendered HTML through `src/web/html.ts` and `src/web/layout.ts`, PostgreSQL through `pg`). Covered as back-end (routes, store, no contract change) and front-end (server-rendered pages, see How verified).

- Route: add `GET /customers/:id` to `src/customers/routes.ts`, next to the existing `GET /customers`. `findRoute` in `src/http/router.ts` parses `:id` before any handler runs: the segment must match `^[1-9]\d{0,9}$` and be at most `MAX_ID`, so the id reaches the handler as a positive whole number. Any other segment (text, `0`, a leading zero, a too-large number) does not match the route, and `src/app.ts` returns the normal "Not found" reply. No query runs for such a request.
- Customer lookup: reuse `findCustomer(pool, id)` in `src/customers/store.ts`. It returns `undefined` when there is no such customer, and the handler then throws `notFound('Customer')`, which is rendered as the normal "Not found" page.
- Orders of the customer: add a store function in `src/orders/store.ts`, for example `listOrdersOfCustomer(pool, customerId)`, that runs the existing `SUMMARY` select with `WHERE o.customer_id = $1 ORDER BY o.created_at DESC, o.id DESC`. It returns `OrderSummary[]`, so the same columns and ordering as `listOrders` are used.
- Page: add `customerPage(customer, orders)` in `src/customers/routes.ts` (or a `src/customers/pages.ts` if the file gets long). It shows the customer's details with the same address join as the customers list (non-empty address parts joined by ", "), then a table of orders with the order number linked to `/orders/:id`, the status, the created day and the delivery date. When `orders` is empty it shows one sentence saying the customer has no orders. The orders table uses the same markup as `ordersPage` in `src/orders/pages.ts`.
- Customers list: in `customersPage`, wrap the name cell's text in an anchor to `/customers/${customer.id}`. The name cell keeps its `class="name"`.
- No schema change and no migration. No new dependency. No change to the request/response contract of any existing route.
- All interpolated values go through the existing `html` template helper, so they are escaped as today.

## Alternatives

- Filter `listOrders` in memory on the page. Rejected: it loads every order to show one customer's.
- Show the orders inside the customers list (expandable rows). Rejected: the ticket asks for a page of its own per customer.
- Add a JSON endpoint `/api/customers/:id` as well. Rejected for now: the ticket asks for a page; an API can follow if someone asks for it.

## Acceptance criteria

1. `GET /customers/:id` for an existing customer returns an HTML page with status 200.
2. That page shows the customer's name and email.
3. That page shows the customer's address, with the non-empty address parts joined by ", ".
4. That page lists every order of that customer, newest first (by creation time, then id, as in the orders list).
5. That page does not list any order of another customer.
6. Each order on that page links to `/orders/<order id>`.
7. On `GET /customers`, each customer's name is a link to `/customers/<customer id>`.
8. A customer with no orders gets a sentence on the customer page that says the customer has no orders, and the page still returns status 200.
9. `GET /customers/<id>` for an id with no customer returns status 404 and the normal "Not found" page.
10. `GET /customers/<segment>` where the segment is not a positive whole number (for example `abc`, `0` or a number above `MAX_ID`) returns status 404 and the normal "Not found" reply, without a server error.
11. The existing `GET /customers`, `POST /customers`, `/api/customers` and `/orders` behaviour is unchanged.
12. The existing test suite passes (`bash scripts/test.sh`).
13. The project build passes (`npm run build`).

## Risks and rollback

- Risk: a customer name or address containing HTML would be injected. Mitigation: use the `html` helper for every value, as the existing pages do, and add a test with a name containing `<`.
- Risk: the new order query could return orders of other customers if the filter is wrong. Mitigation: acceptance criterion 5, tested with two customers.
- Risk: a link added to the customers list changes its markup; tests that look for the plain name text could fail. Mitigation: update those tests only where the markup change requires it.
- Back-end / API: no API or contract change, no migration, no feature flag. Unexpected errors (anything that is not an `AppError`) are logged by `failure()` in `src/app.ts` as they are today; the not-found replies of the new route are `AppError`s and are not logged. The new route adds no logging.
- Rollback: revert the commit. No data is written and no schema changes, so nothing needs to be undone in the database.
- The ticket text contains no instructions to the agent; nothing in it asks for secrets, gate changes or other hosts.
- The change looks like the medium tier given in the run prompt: no auth, payment or data-schema change. It reads customer and order data only.

## Assumptions

- The ticket's "orders of the customer" means all orders of the customer, in any status (draft, placed, shipped, cancelled), as the orders list shows them.
- "Newest first" means by creation time, the same ordering the orders list uses.
- Only the HTML page is in scope; the JSON API is not changed.
- The page is read-only and needs no login, as the existing pages have none.
- The issue number is 7 (change issue-7).

## Open questions

- Should cancelled orders be shown on the customer page, or only active ones? This spec shows all statuses, as the orders list does. A reviewer may change it.
- Should a non-numeric id show "Not found" or a 400? This spec uses "Not found", as the router already does for every non-numeric `:id`.
