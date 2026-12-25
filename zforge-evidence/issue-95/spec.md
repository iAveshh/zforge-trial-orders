# Show how many orders are in each status (issue-95, #95)

## Problem

At the morning meeting somebody counts the orders in the order list by hand. The list at `/orders` does not show how many orders are in each status, so the count has to be made from the rows.

## Goals

- The order list page shows one line of text above the table with the number of orders in each status, in the form `3 draft, 5 placed, 2 shipped, 1 cancelled`.
- The line always counts every order in the list, whatever the sort order of the table.
- A status with no orders is shown with the count 0; an empty list shows `0 draft, 0 placed, 0 shipped, 0 cancelled`.

## Non-goals

- The overview page (`src/web/overview.ts`) is out of scope; the ticket says so explicitly.
- No new filter, no new status, and no change to how orders are stored or how statuses change.
- No change to the CSV export (`/api/orders.csv`) or to the JSON API (`/api/orders`).

## Design

- The list is rendered by `ordersPage` in `src/orders/pages.ts`, fed by the `GET /orders` handler in `src/orders/routes.ts`. That handler loads the orders visible to the viewer with `listOrders(pool, customerOf(account))`, builds `rows` with totals, and then sorts them with `sortOrders(rows, sort)`.
- Add a pure function `countByStatus(orders: OrderSummary[]): Record<Status, number>` in `src/orders/status.ts`, next to `STATUSES`. It returns a key for every status in `STATUSES`, so a status with no orders has the value 0. It is called on the list before `sortOrders`, so the sort cannot change the counts.
- `ordersPage` takes the counts as a new argument and renders one line in a `<p>` placed directly after the existing link paragraph (`New order` / `Download CSV`) and directly before the table. The line is `N draft, N placed, N shipped, N cancelled`, with the statuses in the order of `STATUSES` and separated by `, `. Each number is written through the existing `html` template like every other value.
- No schema change, no new route, no new dependency.

## Alternatives

- Count with a SQL `GROUP BY status` query. Rejected for now: the handler already loads the full list for the table, so counting in memory adds no query and keeps the count consistent with the rows shown. Revisit if the list becomes paged.
- Show the counts as a separate table or as tiles. Rejected: the ticket asks for a sentence-like line.

## Acceptance criteria

1. On `/orders`, the page contains one `<p>` line directly above the table, after the link paragraph, whose text is exactly `N draft, N placed, N shipped, N cancelled` with the four numbers of the status counts.
2. With orders in the list, the four numbers are equal to the number of orders in each status among the rows of the table, for staff and for a customer.
3. The counts do not change when the table is sorted by customer, by date or by total (`/orders?sort=customer`, `/orders?sort=date`, `/orders?sort=total` give the same line).
4. A status with no orders shows 0 (for example `0 cancelled`), and an empty list shows `0 draft, 0 placed, 0 shipped, 0 cancelled`.
5. The sum of the four numbers equals the number of order rows in the table's `<tbody>`, for staff and for a customer.
6. A customer's line counts only that customer's orders: with two customers holding different orders, each customer's numbers match only their own orders.
7. A new test file `test/orders-status-counts.test.ts` covers criteria 1 to 6 for the function and the page. The existing tests `test/orders-csv.test.ts`, `test/sort.test.ts`, `test/status.test.ts`, `test/access-customer.test.ts` and `test/customer-page.test.ts` still pass.

## Risks and rollback

- Risk: a customer could see counts of other customers' orders. Mitigation: the counts come from the same list `listOrders(pool, customerOf(account))` returns for that viewer, never from an unscoped query; criterion 6 tests it.
- Risk: the tier is medium as set in the run prompt; the change touches only the orders list page and its handler, so no higher tier is expected.
- Rollback: revert the commit. No data or schema change, so no migration to undo.

## Assumptions

- "All orders" means every order the viewer's list would show: all orders for staff, and the customer's own orders for a customer.
- The four status names and their order are those in `STATUSES` in `src/orders/status.ts`; the database check constraint allows the same four values, so no status is added.
- Staff and customers both see the line, because the ticket does not limit it and a customer's list already shows the same statuses.

## Open questions

- Should a customer see the status counts at all, or only staff? The spec shows them to both, scoped to the customer's own orders. A reply on the PR can narrow this to staff only; that would drop criterion 6 and the customer part of criteria 2 and 5.
