# Plan: invoice state in the order list (issue-93)

Tier: medium. Spec: `zforge-evidence/issue-93/spec.md`. Tasks: 3. Each task ends with the tree green. Tests come first inside each task: write the new cases, run them and see them fail, then implement and see them pass. The test command is `bash scripts/test.sh` (type check, then the tests). zforge formats the change's files; no task formats files.

## Task 1: the Invoice column with its tests

Tests first:
- Create `test/orders-invoice-state.test.ts`. Set up the app as the invoice block of `test/orders.test.ts` does: `startInvoiceService()` and `startApp({ invoiceServiceUrl: stub.url })`, closing both in `afterAll`. Use `newProduct`, `newOrder`, `placedOrder` and `SHIPMENT` from `test/helpers/orders.ts`.
- Cases:
  1. The list at `/orders` has the header `<th>Invoice</th>`, placed right after `Status`.
  2. An order with no invoice (a draft, and a placed order with no invoice) shows `none` in its row.
  3. An order whose invoice is open (`POST /api/orders/:id/invoice`, not paid) shows `open`.
  4. An order whose invoice is paid (`POST /api/invoices/:id/pay` with `{ cardToken: 'tok_ok' }`) shows `paid`.
  5. Each row shows its own state: build one order per state, read each row by its link `href="/orders/<id>"`, and compare the cell with the state of that order.
  6. AC8: for each invoiced order, the cell equals the status of its invoice on the invoice page `GET /invoices/:id` (the invoice page shows the status of the invoice, and the test asserts the same value appears there); for an order with no invoice the cell is `none`.
  7. AC9: a customer account (helpers in `test/helpers/access.ts`, as `test/access-ownership.test.ts` does) sees the Invoice column. Create two customers with one order each, one order paid and one open. The first customer's list has only that customer's own row, with its state; the second customer's list does not contain the first customer's order id.
- Command: `bash scripts/test.sh`. Expected result after writing the cases and before implementing: the new cases fail (no Invoice column); other tests pass.

Implementation, in this order:
- `src/orders/sort.ts`: in `ListedOrder`, add `invoiceState: 'none' | 'open' | 'paid';` next to `totals`. In `test/sort.test.ts`, the `order()` helper returns `invoiceState: 'none'` so the type check passes.
- `src/orders/routes.ts`, the `GET /orders` handler: after `listLinesOf`, when there are orders, run `SELECT order_id, status FROM invoices WHERE order_id = ANY($1::int[])` with the order ids as the parameter; skip the query when the list is empty, as `listLinesOf` does. Build a map from order id to status. Each row becomes `{ ...order, totals, invoiceState: map.get(order.id) ?? 'none' }`. Do not change `src/orders/store.ts`, `/api/orders` or `/api/orders.csv`.
- `src/orders/pages.ts`, function `ordersPage`: add `<th>Invoice</th>` after the `Status` header, and `<td>${order.invoiceState}</td>` after the status cell in each row. The other columns, links and sort headers stay as they are.

Expected result after implementing: `bash scripts/test.sh` passes, including all new cases and the existing ones: the sort links and Total column (`order list sorting`, `order pages` in `test/orders.test.ts`), the API field list (`keeps the API list as it was`), and the CSV tests in `test/orders-csv.test.ts`. These show AC5 and AC6.

Commit message: `Show the invoice state in the order list`

## Task 2: build

Files: none.

Commands, in order:
1. `bash scripts/test.sh`, expected result: passes.
2. `npm run build`, expected result: passes.

If either fails, fix the cause in Task 1's files, then run both again. Commit only if files changed.

## Acceptance criteria mapping

- AC1 (header `Invoice`): Task 1 case 1.
- AC2 (`none`): Task 1 case 2.
- AC3 (`open`): Task 1 case 3.
- AC4 (`paid`): Task 1 case 4.
- AC5 (other columns, order and sort links unchanged): the existing sort and column tests in `test/orders.test.ts`, run in Task 1.
- AC6 (JSON and CSV unchanged): `src/orders/store.ts` and the two routes are not touched; the existing `keeps the API list as it was` test and `test/orders-csv.test.ts` run in Task 1.
- AC7 (tests and build pass): Task 2.
- AC8 (same state as the invoice page): Task 1 case 6.
- AC9 (customer sees the column, only own orders): Task 1 case 7.
