# Plan: show the invoice number on the order page (issue-9)

Tier: medium. Spec: `zforge-evidence/issue-9/spec.md`. Test command: `bash scripts/test.sh`. Build command: `npm run build`. Install: `bash scripts/install.sh`.

Verified facts the tasks rely on:
- The order JSON comes from `POST /api/orders`, `POST /api/orders/:id/lines`, and `POST /api/orders/:id/{place,cancel,ship}` (`src/orders/routes.ts`). There is no `GET /api/orders/:id`.
- `serviceRequest` in `src/invoices/store.ts` (line 43) builds the invoice-service request from named fields only (`number`, `issued_on`, `customer`, `lines`, `shipping_cents`). It does not forward the `Order`, so the new field does not reach the Python service.
- `test/orders.test.ts` exists for the order API; `test/invoices.test.ts` line 125 holds the exact-link assertion.
- The current suite passes: 11 files, 102 tests.

Each task leaves the tree green, except the red step of Task 1, which is expected to fail. Every task ends with the test command; the last task also runs the build command.

## Task 1: Failing tests for the number on the page and in the JSON

Files:
- `test/invoices.test.ts`, line 125: the expected link becomes `<a href="${path}">Invoice ${number}</a>`. Read `number` with a DB query, as the file already does for payments and counts: `SELECT number FROM invoices WHERE order_id = $1` with `[order.id]`. The expected string is `Invoice INV-<year>-<5 digits>`, for example `Invoice INV-2026-00001`.
- `test/invoices.test.ts`, new test in `invoice pages`: an order without an invoice (a draft from `newOrder(app)`, or a placed order) renders no `href="/invoices/` link on `GET /orders/<id>`.
- `test/orders.test.ts`, new tests:
  - An invoiced order's response from `POST /api/orders/:id/ship` (invoice the placed order first, then ship it with `SHIPMENT`) has `invoiceNumber` equal to the number in the `invoices` table, and `invoiceId` equal to its id.
  - The response of `POST /api/orders` (the `newOrder` helper) has `invoiceId: null` and `invoiceNumber: null`.

Red step: `bash scripts/test.sh`. Expected result: fails. The new `invoiceNumber` assertions fail (the field is missing) and the link-text assertion fails (the link still reads `Invoice`). The no-invoice test passes already, because the page has no invoice link today; it is a guard that must keep passing.

Commit: `Test the invoice number on the order page and in the order JSON (issue-9)`.

## Task 2: Carry the invoice number in the order

Files:
- `src/orders/store.ts`: add `invoiceNumber: string | null;` to the `Order` interface next to `invoiceId`.
- `src/orders/store.ts`, `getOrder`: change the query to `SELECT id, number FROM invoices WHERE order_id = $1`, and set `invoiceId: invoice.rows[0]?.id ?? null` and `invoiceNumber: invoice.rows[0]?.number ?? null`.
- Run `npm run build` after the change. Any other object literal typed as `Order` that lacks the field fails to compile; add the field to each one found. None is expected, because the rest of the code uses `getOrder`.

Green step: `bash scripts/test.sh`. Expected result: the JSON tests from Task 1 pass. The page link test still fails until Task 3.

Commit: `Add the invoice number to the order (issue-9)`.

## Task 3: Render the number in the invoice link

Files:
- `src/orders/pages.ts`, line 148: replace the link with `${order.invoiceId !== null && html`<p><a href="/invoices/${order.invoiceId}">Invoice ${order.invoiceNumber}</a></p>`}`. The `html` helper escapes the number.
- `ordersPage`, `actions` and the rest of `pages.ts` are not changed.

Green step: `bash scripts/test.sh`. Expected result: all tests pass. The link points to the same `/invoices/<id>` and reads `Invoice INV-…`; the draft order page has no invoice link.

Commit: `Show the invoice number on the order page (issue-9)`.

## Task 4: Document the field

Files:
- `docs/api.md`, line 49: change "its `invoiceId`" to "its `invoiceId` and `invoiceNumber` (the number of the invoice, or `null` without an invoice)". State that the field is additive.

Check: `bash scripts/test.sh`. Expected result: passes (the markdown change is not covered by a test).

Commit: `Document invoiceNumber in the API (issue-9)`.

## Task 5: Final verification

- `bash scripts/test.sh`: expected result "passes" (all test files, including the order list and invoice service tests).
- `npm run build`: expected result "passes".

No commit is needed if nothing changed in this task.

## Acceptance criteria mapping

- AC1 (link shows the number): Tasks 1, 3.
- AC2 (link still points to `/invoices/<id>`): Tasks 1, 3.
- AC3 (order without invoice unchanged): Tasks 1 (guard on `href="/invoices/`), 3.
- AC4 (JSON gains `invoiceNumber`, documented): Tasks 1, 2, 4.
- AC5 (order list unchanged): Task 2 (`ordersPage` and `listOrders` are not touched; the existing list tests pass).
- AC6 (test and build pass): Task 5.

## Notes for the build

- The build uses only the test command and the build command as project commands; no `npx`, no direct `vitest` or `tsc` calls.
- The change adds no formatting step.
- The change reads no local-service variables and hard-codes none.
- Do not touch `zforge.yaml`, `.github/workflows/**`, `.claude/**`, `.zforge/**` or `invoice-service/`.
