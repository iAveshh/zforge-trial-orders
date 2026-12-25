# Show the invoice state in the order list

## Why

Staff see which orders are paid only by opening each order one by one, and the order list at `/orders` does not show whether an order has an invoice or whether that invoice is paid. The list should show the invoice state of each order.

## What changed

- The order list at `/orders` has an `Invoice` column after `Status`. Each row shows `none` when the order has no invoice, `open` when its invoice is not paid, and `paid` when its invoice is paid.
- The state is read from the stored invoice in one extra query for the listed orders (`src/orders/routes.ts`). An order with no invoice row shows `none`.
- The page row type `ListedOrder` carries the state as `invoiceState` (`src/orders/sort.ts`); the page renders it as plain text (`src/orders/pages.ts`).
- Customers see the same column, and only for their own orders, because the invoice query runs over the order ids already filtered for the signed-in account.
- The JSON API `/api/orders`, the CSV export `/api/orders.csv`, how invoices are created, paid and stored, and the database schema are not changed.

## How verified

- `bash scripts/test.sh` (type check and all test files) passed, and `npm run build` passed.
- The new tests are in `test/orders-invoice-state.test.ts`. They cover the three states, one state per row, the state matching the invoice page, the state not changing when an invoice is shipped with its order, and a customer seeing only its own states.
- `test/sort.test.ts` was updated for the new `invoiceState` field and passes.
- The existing JSON and CSV tests (`test/orders.test.ts`, `test/orders-csv.test.ts`) pass, unchanged.
- Manual checks: none. The page was not opened in a browser.
- Not verified: how the Invoice column looks on a narrow screen, and whether any code outside `src/orders/` builds a `ListedOrder` without the new field (the type check passes, so none does).

Acceptance criteria:

- AC1: test/orders-invoice-state.test.ts "has an Invoice column right after Status (AC1)" - passed
- AC2: test/orders-invoice-state.test.ts "shows none for a draft and for a placed order with no invoice (AC2)" - passed
- AC3: test/orders-invoice-state.test.ts "shows open for an order whose invoice is not paid (AC3)" - passed
- AC4: test/orders-invoice-state.test.ts "shows paid for an order whose invoice is paid (AC4)" - passed
- AC5: diff review: only the Invoice header and cell were added, and the sort links are unchanged; test/sort.test.ts passes - passed
- AC6: test/orders.test.ts and test/orders-csv.test.ts, unchanged, pass - passed
- AC7: `bash scripts/test.sh` and `npm run build` both exit 0 - passed
- AC8: test/orders-invoice-state.test.ts "shows the same state as the invoice page, and none for an order with no invoice (AC8)" - passed
- AC9: test/orders-invoice-state.test.ts "order list invoice state for customers (AC9)" - passed

## Risk and rollback

- Risk: an order with two invoices would show only one state. `createInvoice` refuses a second invoice for an order under the order lock, so one row per order is expected. This rests on the application check, not on a database constraint.
- Risk: the list page is shared with customers, so customers see the new column. It shows them only their own orders' states.
- Rollback: revert the commit. There is no data or schema change, so nothing else needs undoing.

## Out of scope

- The invoice number.
- The JSON API `/api/orders` and the CSV export `/api/orders.csv`.
- Filtering or sorting by invoice state.
- A database constraint for one invoice per order.
