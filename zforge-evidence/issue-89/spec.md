# Filter the order list by status (issue-89, #89)

## Problem

The warehouse only cares about placed orders and scrolls past the rest. The order list at `/orders` always shows every order, so staff cannot narrow it to one status.

## Goals

- `/orders?status=<status>` shows only the orders with that status, for each of the four statuses: `draft`, `placed`, `shipped` and `cancelled`.
- Links above the list lead to each status and to all orders.
- Without `status`, or with a value that is not a known status, the list shows all orders, as it does today.

## Non-goals

- The API. `GET /api/orders` and `GET /api/orders.csv` keep returning every order (the ticket puts the API out of scope).
- New statuses, new status transitions or any change to how orders are placed, shipped or cancelled.
- Filtering by anything other than status (customer, date, delivery).
- Persisting the chosen filter between visits; the filter lives in the URL only.

## Design

- Parse the `status` query value with a small helper next to `parseSort` in `src/orders/sort.ts` (or a sibling module): it returns one of the `STATUSES` from `src/orders/status.ts` when the value is exactly one of them, and `undefined` otherwise. A repeated `status` parameter counts as unknown, the same rule `parseSort` uses for `sort`.
- In the `GET /orders` route (`src/orders/routes.ts`), keep the orders whose status matches before the line totals are computed. The customer scope (`customerOf`) still applies first, so a customer sees only their own orders filtered by status.
- In `ordersPage` (`src/orders/pages.ts`), add a row of links above the table: "All", "Draft", "Placed", "Shipped", "Cancelled". Each link points to `/orders` or `/orders?status=<status>`. The link for the active filter is shown as plain text, not as a link. The row is shown to staff and to customers alike, because customers also see the list. `ordersPage` gains two parameters, the active status (or none) and the active sort key, so that it can mark the active link and build the sort links; its callers are updated to pass them.
- The column-header sort links keep the active `status` value, so that sorting does not drop the filter. The sort and the status filter combine.
- Status values are fixed known strings, so no escaping beyond the existing `html` template is needed.
- No schema, migration or configuration change.

## Alternatives

- Filter in the API and have the page call it: rejected, because the ticket puts the API out of scope and the page already reads the store directly.
- A client-side filter with JavaScript over the full table: rejected; the server renders the list, and the query string gives a link that can be bookmarked and shared.
- A dropdown instead of links: rejected; the ticket asks for links above the list.

## Acceptance criteria

1. `/orders?status=placed` shows only orders whose status is `placed`; the rows of every other status are absent. The same holds for `draft`, `shipped` and `cancelled`.
2. The list has links above it labelled All, Draft, Placed, Shipped and Cancelled. Each status link goes to `/orders?status=<that status>` and the All link goes to `/orders`.
3. `/orders` with no `status` parameter shows every order, as before.
4. `/orders?status=unknown` (any value that is not one of the four statuses) shows every order, as before.
5. `/orders?status=placed&sort=total` shows only placed orders in total order; the column sort links on a filtered page keep `status=placed` in their URL.
6. For a customer, `/orders?status=<status>` shows only that customer's orders with that status, and the customer view still has no "New order" link.
7. `GET /api/orders` and `GET /api/orders.csv` return the same results as before this change, with or without a `status` parameter.

## Risks and rollback

- Low risk: a read-only change to the list page and one route. No data is written.
- Risk of a broken link or a dropped filter when sorting; covered by acceptance criteria 2 and 5.
- Rollback: revert the commit. Nothing is stored, so no data needs restoring.
- The ticket text contains no instructions to the agent; nothing in it was acted on.
- The run prompt gives the tier as medium. The change touches only the order list page, its route and the sort helper, and no path or label suggests a higher tier.

## Assumptions

- The four statuses are exactly those in `STATUSES` in `src/orders/status.ts`: `draft`, `placed`, `shipped` and `cancelled`.
- The filter applies to the HTML list at `/orders` only (the ticket's "order list"; the API is out of scope).
- The status links appear on both the staff and the customer view of the list, since both use the same page.
- The status label text uses the names as the page already shows them (lower-case status words are shown in the Status column; the link labels capitalise them).

## Open questions

- Should the CSV export (`/api/orders.csv`, linked as "Download CSV" on the list) follow the status filter when the list is filtered? Assumed no for this change, since the ticket puts the API out of scope and the export is a download of all orders. If the requester wants it, it can be a follow-up.
