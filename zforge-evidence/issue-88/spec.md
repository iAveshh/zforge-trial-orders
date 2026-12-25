# Show the city in the order list (issue-88, #88)

## Problem

The driver plans the tour from the order list (`/orders`) and needs to know the city each order goes to. Today the list shows the customer's name but not the city, so the driver must open each order or customer to find it.

## Goals

- The order list page (`/orders`) has a column `City` that shows the city of the order's customer.
- The column is visible to every role that can see the list (admin, staff and customer views), because it uses the same page.

## Non-goals

- No change to the order detail page, the customer pages, the invoices or the new-order form.
- No change to the JSON API (`GET /api/orders`, `GET /api/orders/:id`) or the CSV export (`GET /api/orders.csv`): their fields, columns and values stay as they are.
- No change to the shared order summary query (`SUMMARY` in `src/orders/store.ts`) or to the `OrderSummary` type.
- No sorting or filtering by city.
- No other pages (the ticket's "Out of scope").
- No schema change or migration: the city is already stored on each customer (`customers.city`).

## Design

- Only the HTML `/orders` route (`src/orders/routes.ts`, the `GET /orders` handler) changes. It already loads the customers with `listCustomers`. Build a map from customer id to city from that list, and give each page row its customer's city (for example a `customerCity` field on the row passed to `ordersPage`, typed in `src/orders/sort.ts` as an extension of `ListedOrder`, not of `OrderSummary`).
- `ordersPage` in `src/orders/pages.ts` renders one new header cell `City` after the `Customer` header and one matching cell `${order.customerCity}` after the customer name cell, using the same `html` template escaping as the other cells.
- Because `SUMMARY`, `listOrders`, `listOrderExport`, `getOrder` and the customer page queries are not touched, the JSON and CSV outputs cannot change.
- The sort links and `sortOrders` logic stay unchanged; sorting still uses the customer name.
- Customer role: `listCustomers` is called for every role on this route; only the rows of the orders the viewer may see are rendered, so a customer sees only the city of their own customer record. (If `listCustomers` is judged too broad for a customer account, add a query for the cities of the listed customer ids only; this is a build choice, not a behaviour change.)

## Alternatives

- Add the city to the shared order summary query. Rejected: it would also change `GET /api/orders`, the order detail data and the customer page, which the ticket does not ask for.
- Look up the city per order. Rejected: one extra query per row, where one customer list is enough.
- Show the full address on the list. Rejected: the ticket asks for the city only, and a wider column reads worse.
- Add the city to the CSV and the API as well. Rejected for this change: the ticket asks for the list only; a follow-up can add it if the driver needs it there.

## Acceptance criteria

1. The order list page at `/orders` has a column headed `City` placed after the `Customer` column.
2. For each row of the order list, the `City` cell shows the city stored on that order's customer record.
3. The `City` column appears for an admin, for a staff account and for a customer account viewing their own orders; a customer account sees the city of its own customer record in its rows.
4. The `City` cell is HTML-escaped like the other cells: a test customer whose city contains `<` or `&` is shown as text, not as markup.
5. `GET /api/orders`, `GET /api/orders/:id` and `GET /api/orders.csv` return the same fields, columns and values as before this change (a test compares the responses before and after, or checks the code path is untouched; the CSV header stays `order,customer,status,created,delivery,total`).
6. The existing sort links on `/orders` (customer, date, total) still sort the rows as before.
7. `bash scripts/test.sh` and `npm run build` pass.

## Risks and rollback

- Low risk: a read-only change to one route and one page. No schema change, no data change, no new route, no change to the shared order query.
- Risk: loading all customers on `/orders` for a customer account. It returns more rows than the customer needs, but the page only renders the viewer's own orders' cities. The build may narrow this to the listed ids.
- Rollback: revert the commit; nothing is stored.
- The ticket text contains no instructions to change rules, gates or config; nothing in it was acted on.
- The tier stays `medium` as the run prompt says; no path or label in the change looks riskier.

## Assumptions

- "The order list" means the HTML page at `/orders`, not the API or the CSV export.
- "The city of the customer" means `customers.city` on the order's customer record (not a warehouse city, and not a delivery address; orders have none of their own).
- The customer view of `/orders` (a customer's own orders) also shows the column, because it is the same page.

## Open questions

- None for the build. If the driver also needs the city in the CSV export or the API, that is a follow-up ticket.
