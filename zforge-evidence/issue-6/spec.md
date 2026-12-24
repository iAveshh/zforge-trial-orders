# Export orders as CSV (issue-6, #6)

## Problem

The bookkeeper types the orders into a table every month. There is no way to get all orders out of the system in one file, so each month's figures are copied by hand, which is slow and error-prone.

## Goals

- `GET /api/orders.csv` returns every order as one CSV file, newest first, with the head line `order,customer,status,created,delivery,total`.
- Dates are written as `YYYY-MM-DD` and amounts as `NNN.NN` (two decimals, a dot, no currency sign), the same form the rest of the app shows.
- The `total` column is the amount the customer pays, as on the invoice: the `total_cents` of the order's invoice, in major units.
- Fields that contain a comma, a double quote or a line break are quoted per RFC 4180, so that a spreadsheet program opens every row in the right columns.
- The orders page (`/orders`) has a link to the file.

## Non-goals

- Exporting a single order line (out of scope on the ticket).
- Exporting order lines, invoices, customers or products as separate files.
- Filtering, paging or date ranges on the export; it always returns all orders.
- Computing a total for an order that has no invoice (see Assumptions).
- Changing how orders, invoices or totals are stored or calculated.

## Design

Repository type: a TypeScript HTTP service (`src/`) with a Postgres database and a Python invoice service that computes invoice totals. The change is in the TypeScript app only; the invoice service and the database schema are not changed.

- Route: add `GET /api/orders.csv` to `src/orders/routes.ts`, beside `GET /api/orders`. It reads the same list as `listOrders` (already ordered `created_at DESC, id DESC`), so "newest first" needs no new sort.
- Total: `listOrders` does not carry the invoice total. Add a store function (for example `listOrderExport` in `src/orders/store.ts`) that selects the order summary together with `i.total_cents` from `LEFT JOIN invoices i ON i.order_id = o.id`, in the same order. `invoices.order_id` is `UNIQUE` (`db/migrations/003_invoicing.sql`), so the join yields at most one row per order and cannot duplicate rows. An order without an invoice has a null total.
- Money: `total_cents` is `bigint`; `src/db/pool.ts` already parses int8 to a JavaScript number (safe-integer check), so no explicit conversion is needed. The CSV module converts cents to `NNN.NN` with the existing `formatCents` in `src/shared/text.ts`.
- Dates: `delivery_date` is a `date` column; `src/db/pool.ts` already returns it as the text `YYYY-MM-DD`, so it is written as is. A null delivery date becomes an empty field, never the text `null`. `created_at` is a timestamp and is written as `toISOString().slice(0, 10)`, the same form `src/orders/pages.ts` uses.
- CSV module: a small pure module (for example `src/orders/csv.ts`) with the escaping function: a field is quoted when it contains `,`, `"`, `\r` or `\n`, and inner double quotes are doubled. Rows end with CRLF (`\r\n`) as RFC 4180 specifies, including the last row. A header-only file is returned when there are no orders.
- Response: `200` with `Content-Type: text/csv; charset=utf-8` and `Content-Disposition: attachment; filename="orders.csv"`. The router currently answers with `json` or `page` only; add a reply kind for raw text (for example `{ text, contentType }`) in `src/http/router.ts` and the server code that writes replies, keeping the existing reply kinds unchanged.
- Page link: add a link "Download CSV" to `/api/orders.csv` next to "New order" in `ordersPage` in `src/orders/pages.ts`.
- Documentation: add the endpoint to `docs/api.md` under Orders.
- Tests: add tests beside the existing order tests (`test/orders.test.ts` or a new `test/orders-csv.test.ts`), using the database test helpers. Unit tests for the CSV escaping and the money formatting go with them.
- Errors: a database error follows the existing error handling; no new error codes.

The `delivery` column is the order's `delivery_date`, empty when the order has not been placed. The `created` column is the order's `created_at` as a date. The `status` column is the order's status as stored. The `customer` column is the customer's name.

## Alternatives

- Compute the total in the app from the lines (quantity times unit price, plus tax per line, rounded half up): rejected for now, because the invoice service also adds shipping and is the source of truth for what the customer pays; a local calculation could disagree with the invoice. This would need its own ticket.
- Generate the file in the invoice service (Python): rejected; the orders live in the TypeScript app and its database.
- Use a CSV library: rejected; the escaping rule is small and fully covered by tests, so a new dependency and its review are not needed.
- Export through the orders page form (POST download): rejected; a plain GET link is what the ticket asks for and is easier to test.

## Acceptance criteria

1. `GET /api/orders.csv` returns status 200 with a `text/csv` content type and an attachment file name `orders.csv`.
2. The first line of the file is exactly `order,customer,status,created,delivery,total` followed by CRLF, and every row ends with CRLF, including the last.
3. The rows contain every order in the database, newest first (same order as `GET /api/orders`), one row per order, and no order lines.
4. A date is written as `YYYY-MM-DD` (for example `2026-03-02`), and an empty delivery date is an empty field, never the text `null`.
5. A total is written with two decimals and no currency sign (for example `37.50`); it is the `total_cents` of the order's invoice divided by 100.
6. An order without an invoice has an empty `total` field.
7. A field (for example a customer name) that contains a comma, a double quote or a line break is written inside double quotes with inner quotes doubled, so that the row parses back to the original value.
8. An empty database returns just the header line.
9. The orders page (`GET /orders`) contains a link whose href is `/api/orders.csv`.
10. `docs/api.md` lists `GET /api/orders.csv` under Orders.
11. The existing tests still pass with `bash scripts/test.sh`, and `npm run build` succeeds.

## Risks and rollback

- Risk: customer names are free text and may contain CSV or spreadsheet-formula characters (for example a leading `=`). Quoting per RFC 4180 keeps columns right; spreadsheet formula injection is not addressed by this ticket, so the spec records it as a known limit to decide on in review. Open question below.
- Risk: the export reads every order in one query; for a large number of orders the response may be slow or large. The bookkeeper's monthly use keeps this small; no paging is planned.
- Risk: the total is only known after invoicing. Orders not yet invoiced have an empty total, which the bookkeeper may read as zero if the file is not checked. This is stated in the spec so the reviewer can decide.
- Risk: adding a reply kind to the router touches the shared server code. Existing `json` and `page` replies must keep their behaviour; the existing tests cover them.
- Rollback: the change adds one route, one link and one module. Reverting the commit removes the endpoint and the link; no data or schema changes, so nothing needs migrating back.
- No instructions were found in the ticket text that ask for anything outside the change; the ticket asks only for the export.
- The change is not a high-risk change by the classifier (no protected paths, no schema change); the run tier is medium.

## Assumptions

- The invoice's `total_cents` is the amount the customer pays (the ticket says "as on the invoice"); shipping, if any, is already in it.
- An order without an invoice has an empty `total`. The invoice service adds shipping and is the source of truth for what the customer pays, so the app does not compute a total for an order that has none.
- "Every order" means every row of the `orders` table, including draft and cancelled orders, because the ticket says all orders and does not exclude any status.
- The file is read by one bookkeeper at a time; no authentication is added (the app has none on its other pages either).
- The `created` column uses the same date form as the orders page (`created_at` as `YYYY-MM-DD`, UTC, as `pages.ts` already does).

## Open questions

- Should text fields that start with `=`, `+`, `-` or `@` be prefixed with an apostrophe to block spreadsheet formula injection? The ticket asks only for correct quoting; this is proposed as out of scope unless the reviewer asks for it.
- Should the file name include a date (for example `orders-2026-03.csv`)? Proposed: plain `orders.csv`.
