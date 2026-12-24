# Plan: export orders as CSV (issue-6, PR 14)

Tier: medium. Tasks: 6. Each task leaves the tree green. Every task's verification is `bash scripts/test.sh` (type check, vitest suite, invoice service tests). Task 6 also runs `npm run build`. No other project command is used. The tests read the database address from the environment (`databaseUrl()` in `src/db/url.ts`, which takes `DATABASE_URL` first and then `ZFORGE_DB_URL`). The build does not set or depend on `DATABASE_URL`; it uses the `ZFORGE_DB_URL` that zforge sets. No service is started by hand.

Files touched: `src/orders/csv.ts` (new), `src/orders/store.ts`, `src/orders/routes.ts`, `src/orders/pages.ts`, `src/http/router.ts`, `src/app.ts`, `docs/api.md`, `test/orders-csv.test.ts` (new), `test/orders.test.ts`.

Acceptance criteria to tasks: AC1, AC2, AC4, AC8, AC9 to tasks 1 and 3; AC3 to task 3; AC5, AC6, AC7 to tasks 2 and 3; AC10 to task 4; AC11 to task 5; AC12 to task 6.

Choices the approver should see (from the spec's open questions, the spec's defaults are kept): the orders page shows only the "Download CSV" link and no totals; an order with no lines exports `7.50` (the flat shipping that `orderTotals` gives), not an empty field.

Test helpers used: `startApp`, `startInvoiceService` (`test/helpers/app.ts`, `test/helpers/invoice-service.ts`), `newOrder`, `newProduct`, `placedOrder`, `SHIPMENT` (`test/helpers/orders.ts`). `app.db.pool` is the pool of the test database. Customers are created through the API with `POST /api/customers`; the name is trimmed and may contain a line break inside it (max 200 characters), so a name with a comma, quotes and a line break is a valid input.

---

## Task 1: CSV field and line escaping (pure module)

Files: `test/orders-csv.test.ts` (new), `src/orders/csv.ts` (new).

1. Failing test first. In `test/orders-csv.test.ts`, a `describe('csv')` block importing `csvField` and `csvLine` from `../src/orders/csv.js`:
   - `csvField('Harbour Hardware')` is `Harbour Hardware`.
   - `csvField('=SUM(A1)')` is `=SUM(A1)` (no apostrophe, no quotes).
   - `csvField('Smith, J')` is `"Smith, J"`.
   - `csvField('say "hi"')` is `"say ""hi"""`.
   - `csvField('a\nb')` and `csvField('a\rb')` are quoted, with the line break kept inside the quotes.
   - `csvField('')` is `` (empty, no quotes).
   - `csvLine(['a', 'b,c'])` is `a,"b,c"\r\n`.
   - A small parser in the test file splits one quoted row back into fields. The tricky values are `Smith, J` (a comma), `say "hi"` (a quote), `line one\r\nline two` (a CRLF inside a field) and `=SUM(A1)` (a leading `=`). Each is written with `csvField`, parsed back, and equals the original.
   - Money formatting: `test/text.test.ts` already covers `formatCents` (for example `750` gives `7.50`); add `formatCents(750)` to `'7.50'` as an assertion in this test file too, so the CSV tests show it.
   - Verification: `bash scripts/test.sh`. Expected: fails, because `../src/orders/csv.js` does not exist.
2. Implement `src/orders/csv.ts`: `csvField(value: string): string` quotes the value when it contains `,`, `"`, `\r` or `\n`, doubling inner quotes, and returns other values unchanged; `csvLine(fields: string[]): string` joins with `,` and ends with `\r\n`. No dependency is added.
3. Verification: `bash scripts/test.sh`. Expected: passes.
4. Commit message: `Add RFC 4180 field quoting for the orders CSV` followed by a blank line and `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

## Task 2: order export rows (store)

Files: `src/orders/store.ts`, `test/orders-csv.test.ts`.

1. Failing test first, in `describe('order export rows')`, calling `listOrderExport(app.db.pool)` from `../src/orders/store.js`. Setup: one draft order with no lines (created first), one placed order with one line of product price 1000, tax 2000 (the second created), and one shipped order with two lines, created last. Assertions:
   - An empty database returns `[]` (checked before the setup, in a fresh `startApp()`).
   - The result has three rows, newest first: the ids equal `[shipped.id, placed.id, draft.id]`.
   - Each row has exactly the keys `id`, `customerId`, `customerName`, `status`, `deliveryDate`, `note`, `createdAt`, `placedAt`, `totalCents`, and no `lines` key.
   - The draft row (no lines) has `totalCents` 750 and `deliveryDate` `null`.
   - The placed row has `totalCents` 1000 * 1 + 750 + tax 200 = 1950 (net 1750, tax 200, total 1950) and `status` `placed`.
   - The shipped row has `totalCents` equal to `orderTotals(lines).totalCents` for its two lines, where the lines come from `getOrder(app.db.pool, id).lines`.
   - Verification: `bash scripts/test.sh`. Expected: fails, because `listOrderExport` does not exist.
2. Implement `listOrderExport(pool: pg.Pool): Promise<OrderExportRow[]>` in `src/orders/store.ts`:
   - Summary query: export the existing `SUMMARY` constant from `src/orders/store.ts` and use it in both `listOrders` and `listOrderExport`, with `ORDER BY o.created_at DESC, o.id DESC` in each. No second copy of the join.
   - Lines query, once for all orders: `SELECT order_id, quantity, unit_price_cents, tax_rate FROM order_lines`.
   - Group the lines by `order_id` in memory. For each summary row, `totalCents` is `orderTotals(lines).totalCents` from `../pricing/price.js`, with `[]` for an order without lines.
   - `OrderExportRow` is `OrderSummary & { totalCents: number }`. The invoice table is not read.
3. Verification: `bash scripts/test.sh`. Expected: passes.
4. Commit message: `Read every order with its total for the CSV export` followed by a blank line and `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

## Task 3: the export route, its reply kind, and the CSV rows

Files: `src/http/router.ts`, `src/app.ts`, `src/orders/csv.ts`, `src/orders/routes.ts`, `test/orders-csv.test.ts`.

1. Failing tests first, in `describe('GET /api/orders.csv')`, using `startApp()` for most checks and `startInvoiceService()` with `startApp({ invoiceServiceUrl })` for the invoice check. Read the response with a plain `fetch` on `app.base` where headers are needed (`TestApp.get` does not return headers):
   - Status 200; `content-type` is `text/csv; charset=utf-8`; `content-disposition` is `attachment; filename="orders.csv"`.
   - The body starts with `order,customer,status,created,delivery,total\r\n`, and it ends with `\r\n`; splitting on `\r\n` gives a last empty item and every row has six fields.
   - Rows are newest first, one per order, no line rows; the order of the `order` column equals the order of `GET /api/orders`.
   - A placed order's `delivery` is `YYYY-MM-DD` (its `deliveryDate`); a draft order's `delivery` is an empty field, never the text `null`.
   - `created` is the UTC date `YYYY-MM-DD` of `created_at`.
   - Each row's `total` equals `formatCents(orderTotals(lines).totalCents)` with the lines from `getOrder`. One explicit check: an order with no lines has `total` `7.50`.
   - An invoiced order's `total` equals `formatCents(invoice.totalCents)`, using the invoice created through `invoiceApp` with the flow of the 'order page and invoice' block in `test/orders.test.ts`.
   - A customer whose name is `Smith, "Ltd"` plus a line break and `Dept` (sent through `POST /api/customers`) is written as one quoted field with doubled quotes, and the row parses back to the original name.
   - A customer name starting with `=` is written unchanged.
   - An empty database answers exactly `order,customer,status,created,delivery,total\r\n`.
   - Verification: `bash scripts/test.sh`. Expected: fails with 404 for `/api/orders.csv`.
2. Implement:
   - `src/http/router.ts`: add `| { status?: number; text: string; contentType: string; filename?: string }` to `Reply`. The `json`, `page` and `redirect` kinds are unchanged.
   - `src/app.ts` `send()`: add a `text` branch before the others, `if ('text' in reply)`, written with `content-type` set to `contentType`, `x-content-type-options: nosniff`, and with a `filename`, `content-disposition: attachment; filename="<filename>"`. Then narrow the rest with `'page' in reply` (not an `else` on `json`), so `reply.page` type-checks; the `json` and `page` replies are written as before. The filename is a fixed value from code, never user input.
   - `src/orders/csv.ts`: add `ordersCsv(rows: OrderExportRow[]): string` that writes the header with `csvLine`, then one `csvLine` per row with `id` as a number, `customerName`, `status`, `createdAt.toISOString().slice(0, 10)`, `deliveryDate ?? ''`, and `formatCents(totalCents)` from `../shared/text.js`.
   - `src/orders/routes.ts`, next to `GET /api/orders`: `{ method: 'GET', path: '/api/orders.csv', handle: async ({ pool }) => ({ text: ordersCsv(await listOrderExport(pool)), contentType: 'text/csv; charset=utf-8', filename: 'orders.csv' }) }`.
   - A database error goes through the existing error handling; no new error code.
3. Verification: `bash scripts/test.sh`. Expected: passes. The typecheck shows the new `Reply` kind compiles in `send()`.
4. Commit message: `Add GET /api/orders.csv` followed by a blank line and `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

## Task 4: link on the orders page

Files: `src/orders/pages.ts`, `test/orders.test.ts`.

1. Failing test first, in `describe('order pages')` of `test/orders.test.ts`: `(await app.get('/orders')).text` contains `href="/api/orders.csv"` and `Download CSV`.
   - Verification: `bash scripts/test.sh`. Expected: fails.
2. Implement: in `ordersPage` (`src/orders/pages.ts`), next to the `New order` link, add `<a href="/api/orders.csv">Download CSV</a>`. The signature `ordersPage(orders)` is unchanged, and the table is unchanged.
3. Verification: `bash scripts/test.sh`. Expected: passes.
4. Commit message: `Link the CSV export from the orders page` followed by a blank line and `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

## Task 5: API documentation

Files: `docs/api.md`, `test/orders-csv.test.ts`.

1. Failing test first, in `test/orders-csv.test.ts`: read `docs/api.md` with `readFile` (from `node:fs/promises`, path from `new URL('../docs/api.md', import.meta.url)`) and assert that its Orders section (the text from `## Orders` to `## Invoices`) contains `GET /api/orders.csv`, `order,customer,status,created,delivery,total`, and `filename`. Verification: `bash scripts/test.sh`. Expected: fails.
2. Implement: in the Orders section of `docs/api.md`, after the `GET /api/orders` sentence, add a short paragraph: `GET /api/orders.csv` answers with a CSV file named `orders.csv` (not JSON), one row per order, newest first, with the columns `order,customer,status,created,delivery,total`; dates are `YYYY-MM-DD`, amounts are `NNN.NN`, and `total` is the order total with shipping, the same as its invoice total when the order is invoiced.
3. Verification: `bash scripts/test.sh`. Expected: passes.
4. Commit message: `Document the orders CSV export` followed by a blank line and `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

## Task 6: final checks

Files: none, unless a check fails.

1. Verification: `bash scripts/test.sh`. Expected: passes, including the invoice service tests.
2. Verification: `npm run build`. Expected: passes.
3. If either fails, fix it in the task that caused it and run both again.

---

## Notes for the build

- The export reads the stored `unit_price_cents`, `quantity` and `tax_rate` through `orderTotals`; it does not read the invoice table.
- Spreadsheet formula injection is a known limit recorded in the spec; no apostrophe prefix is added.
- The orders page changes only by one link; it shows no totals.
- Orders with no lines export `7.50` (the flat shipping), as `orderTotals` gives.
- `zforge-evidence/` and `zforge-work/` are not committed by the build tasks.
