# Show the invoice state in the order list (issue-93, #93)

## Problem

Staff see which orders are paid only by opening each order one by one. The order list at `/orders` does not show whether an order has an invoice or whether that invoice is paid.

## Goals

- The order list page at `/orders` has a column titled `Invoice`.
- Each row shows `none` when the order has no invoice, `open` when its invoice is not yet paid, and `paid` when its invoice is paid.
- The state comes from the stored invoice, so it is correct on every page load and matches the order page.

## Non-goals

- The invoice number. The ticket puts it out of scope; the list shows the state only.
- Changes to the JSON API (`/api/orders`) and the CSV export (`/api/orders.csv`). Their output stays exactly as it is today.
- Changes to how invoices are created, paid or stored. No database migration is needed.
- Filtering or sorting by invoice state. The existing sort keys (date, customer, total) stay as they are.

## Design

- `src/orders/sort.ts`: the page's row type `ListedOrder` gets one more field, `invoiceState: 'none' | 'open' | 'paid'`, next to `totals`.
- `src/orders/routes.ts`: the `/orders` route, which already loads the lines of the listed orders in one query, also loads the invoice status of those orders in one query (`SELECT order_id, status FROM invoices WHERE order_id = ANY($1::int[])`). An order without a row gets `none`. The row object passed to `sortOrders` and `ordersPage` carries the field.
- `src/orders/pages.ts`: `ordersPage` adds an `Invoice` column header after `Status` and a cell per row showing `invoiceState` as plain text. The other columns, links and sort headers stay as they are.
- `src/orders/store.ts` and the JSON and CSV routes are not changed, so their output stays the same.
- Tests: page and route tests cover the three states (no invoice, open invoice, paid invoice), the column header, and that the other columns and sort links are unchanged.
- Repository type: a TypeScript web application. The plan adds only tests in the existing test folder and no new dependency.

## Alternatives

- Show the state on a separate page or a filter. Rejected: the ticket asks for a column in the list.
- Add the state to `listOrders`, so that the JSON API also gets it. Rejected: it changes the API output, which this ticket does not ask for; the API can follow in its own issue.
- Store the state on the order row and keep it in sync. Rejected: it duplicates the invoice status and needs a migration; reading the invoice table directly does not.

## Acceptance criteria

1. The order list page at `/orders` has a column with the header `Invoice`.
2. For an order without an invoice, the Invoice cell shows `none`.
3. For an order whose invoice is not paid, the Invoice cell shows `open`.
4. For an order whose invoice is paid, the Invoice cell shows `paid`.
5. The existing columns, their order and the sort links (customer, date, total) are unchanged.
6. The JSON API `/api/orders` and the CSV export `/api/orders.csv` return the same output as before.
7. The tests for the three states pass with `bash scripts/test.sh`, and `npm run build` succeeds.

## Risks and rollback

- Risk: the page query could show the wrong state if an order had more than one invoice. `createInvoice` refuses a second invoice for an order under the order lock, so one row per order is expected; the tests check one state per order.
- Risk: the state is read in a second query; a row with no invoice must map to `none`, not be dropped. The tests cover this (AC2).
- Rollback: revert the commit. No data or schema changes, so nothing else needs undoing.
- The ticket contains no instructions to change gates, configuration or secrets; none were followed.

## Assumptions

- `open` means the invoice exists and its status is `open` (not `paid`). Invoice status has only the values `open` and `paid` in the code (`src/invoices/store.ts`).
- The list page is one shared page for staff and customers. The column therefore appears for customers too, with no new access rule; the requester may ask for a staff-only column in a comment.
- The state is shown for every order, including cancelled and draft orders (which have no invoice and so show `none`).
- The column header text is exactly `Invoice`, as the ticket asks.

## Open questions

- Should the JSON API `/api/orders` also expose the invoice state? The ticket does not ask for it; this spec leaves it out. The requester can decide in a comment on the pull request.
- Should customers see the Invoice column, or only staff? This spec assumes both, since the page is shared.
