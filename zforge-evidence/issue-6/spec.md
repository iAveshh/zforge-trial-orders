# Export orders as CSV (issue-6, #6)

## Problem

The bookkeeper types the orders into a table every month. There is no way to get all orders out of the system in one file, so each month's figures are copied by hand, which is slow and error-prone.

## Goals

- `GET /api/orders.csv` returns every order as one CSV file named `orders.csv`, newest first, with the head line `order,customer,status,created,delivery,total`.
- Dates are written as `YYYY-MM-DD` and amounts as `NNN.NN` (two decimals, a dot, no currency sign), the same form the rest of the app shows.
- The `total` column is the order total computed the way the invoice computes it: `orderTotals` over the order's lines, shipping included, in major units. It is filled for every order, whether or not the order has an invoice. For an invoiced order it equals the invoice's `total_cents` divided by 100, because invoicing refuses to save an invoice whose totals differ from `orderTotals`.
- Fields that contain a comma, a double quote or a line break are quoted per RFC 4180, so that a spreadsheet program opens every row in the right columns. Fields are not otherwise changed (no apostrophe prefix).
- The orders page (`/orders`) has a link to the file.

## Non-goals

- Exporting a single order line (out of scope on the ticket).
- Exporting order lines, invoices, customers or products as separate files.
- Filtering, paging or date ranges on the export; it always returns all orders.
- Protecting spreadsheet programs from formulas in cell text (see Risks and rollback).
- Changing how orders, invoices or totals are stored or calculated. `orderTotals` is used as it is.

## Design

Repository type: a TypeScript HTTP service (`src/`) with a Postgres database and a Python invoice service that computes invoice totals. The change is in the TypeScript app only; the invoice service and the database schema are not changed.

- Route: add `GET /api/orders.csv` to `src/orders/routes.ts`, beside `GET /api/orders`.
- Data: add a store function (for example `listOrderExport` in `src/orders/store.ts`) that reads the order summaries with `listOrders`'s SQL and order (`created_at DESC, id DESC`), and reads the lines of all orders in one query (`SELECT order_id, quantity, unit_price_cents, tax_rate FROM order_lines`). The lines are grouped by order in memory, and each order's total is `orderTotals(lines)` from `src/pricing/price.ts`. An order with no lines gets `orderTotals([])`, which is the flat shipping amount (7.50). The invoice table is not read for the export. Reading the lines in one query, not one query per order, keeps the export to a fixed number of queries.
- Money: `unitPriceCents`, `quantity` and `tax_rate` are the stored fields the invoice uses; `total` is the `totalCents` of `orderTotals`, converted to `NNN.NN` with the existing `formatCents` in `src/shared/text.ts`. The pool already parses int8 to a JavaScript number (safe-integer check), so no explicit conversion is needed.
- Dates: `delivery_date` is a `date` column; `src/db/pool.ts` already returns it as the text `YYYY-MM-DD`, so it is written as is. A null delivery date becomes an empty field, never the text `null`. `created_at` is a timestamp and is written as `toISOString().slice(0, 10)`, the same form `src/orders/pages.ts` uses.
- CSV module: a small pure module (for example `src/orders/csv.ts`) with the escaping function: a field is quoted when it contains `,`, `"`, `\r` or `\n`, and inner double quotes are doubled. Fields are otherwise written unchanged. Rows end with CRLF (`\r\n`) as RFC 4180 specifies, including the last row. A header-only file is returned when there are no orders.
- Response: `200` with `Content-Type: text/csv; charset=utf-8` and `Content-Disposition: attachment; filename="orders.csv"`. The router currently answers with `json` or `page` only; add a reply kind for raw text (for example `{ text, contentType }`) in `src/http/router.ts` and the server code that writes replies, keeping the existing reply kinds unchanged.
- Page link: add a link "Download CSV" to `/api/orders.csv` next to "New order" in `ordersPage` in `src/orders/pages.ts`.
- Documentation: add the endpoint to `docs/api.md` under Orders.
- Tests: add tests beside the existing order tests (`test/orders.test.ts` or a new `test/orders-csv.test.ts`), using the database test helpers. Unit tests for the CSV escaping and the money formatting go with them; a test checks that an invoiced order's exported total equals its invoice total.
- Errors: a database error follows the existing error handling; no new error codes.

The `delivery` column is the order's `delivery_date`, empty when the order has not been placed. The `created` column is the order's `created_at` as a date. The `status` column is the order's status as stored. The `customer` column is the customer's name.

## Alternatives

- Read the total from the invoice (`invoices.total_cents`, left join): rejected as the source of the column, because orders without an invoice would have an empty total, which the requester does not want. The invoice total is still the same number, as explained under Goals.
- Generate the file in the invoice service (Python): rejected; the orders live in the TypeScript app and its database.
- Use a CSV library: rejected; the escaping rule is small and fully covered by tests, so a new dependency and its review are not needed.
- Export through the orders page form (POST download): rejected; a plain GET link is what the ticket asks for and is easier to test.
- Prefix text fields that start with `=`, `+`, `-` or `@` with an apostrophe: rejected by the requester's revision (plain correct quoting is enough). Recorded as a known limit below.

## Acceptance criteria

1. `GET /api/orders.csv` returns status 200 with a `text/csv` content type and an attachment file name `orders.csv`.
2. The first line of the file is exactly `order,customer,status,created,delivery,total` followed by CRLF, and every row ends with CRLF, including the last.
3. The rows contain every order in the database, newest first (same order as `GET /api/orders`), one row per order, and no order lines.
4. A date is written as `YYYY-MM-DD` (for example `2026-03-02`), and an empty delivery date is an empty field, never the text `null`.
5. A total is written with two decimals and no currency sign (for example `37.50`). It equals `orderTotals` of the order's lines, shipping included, divided by 100.
6. An order without an invoice has a filled `total` field, computed the same way (never empty). An order with no lines has the flat shipping amount, `7.50`.
7. For an order with an invoice, the exported `total` equals the invoice's `total_cents` divided by 100.
8. A field (for example a customer name) that contains a comma, a double quote or a line break is written inside double quotes with inner quotes doubled, so that the row parses back to the original value. Other fields, including a leading `=`, are written unchanged.
9. An empty database returns just the header line.
10. The orders page (`GET /orders`) contains a link whose href is `/api/orders.csv`.
11. `docs/api.md` lists `GET /api/orders.csv` under Orders.
12. The existing tests still pass with `bash scripts/test.sh`, and `npm run build` succeeds.

## Risks and rollback

- Risk: customer names are free text and may contain CSV or spreadsheet-formula characters (for example a leading `=`). Quoting per RFC 4180 keeps columns right. Spreadsheet formula injection is not addressed: the requester's revision asks for plain quoting and no apostrophe prefix. A spreadsheet program may evaluate such a cell. This is a known limit the reviewer should accept or reject; see Open questions.
- Risk: the export reads every order and all lines in two queries; for a large number of orders the response may be slow or large. The bookkeeper's monthly use keeps this small; no paging is planned.
- Risk: the total of an order that is not yet invoiced is computed, not billed. It can change if the order's lines change before invoicing (draft orders can still get lines). A reader who compares the file with the invoice later may see a difference only for such orders.
- Risk: the export shows a total for orders that were never billed: cancelled orders, and draft orders with no lines (which export as 7.50 of shipping). The bookkeeper may read these as billable. The `status` column shows whether an order is cancelled or draft, and the file has no column that marks an unbilled order; the reviewer should decide whether the file needs one, which would be a change to the agreed columns.
- Risk: adding a reply kind to the router touches the shared server code. Existing `json` and `page` replies must keep their behaviour; the existing tests cover them.
- Rollback: the change adds one route, one link and one module. Reverting the commit removes the endpoint and the link; no data or schema changes, so nothing needs migrating back.
- No instructions were found in the ticket text or the revision that ask for anything outside the change; the ticket asks only for the export.
- The change is not a high-risk change by the classifier (no protected paths, no schema change); the run tier is medium.

## Assumptions

- The invoice's `total_cents` is the amount the customer pays; shipping is in it, because `orderTotals` adds the flat shipping (`SHIPPING_CENTS`) and invoicing refuses to save a different total.
- The revision's statement that the orders page already shows this total is not true of the repository today: `ordersPage` in `src/orders/pages.ts` shows no total, and `orderTotals` is used only by the invoice code. The spec therefore takes the revision's rule (the `orderTotals` total, shipping included, for every order) as the definition of the column; the orders page is not changed to show totals.
- "Every order" means every row of the `orders` table, including draft and cancelled orders, because the ticket says all orders and does not exclude any status.
- The file is read by one bookkeeper at a time; no authentication is added (the app has none on its other pages either).
- The `created` column uses the same date form as the orders page (`created_at` as `YYYY-MM-DD`, UTC, as `pages.ts` already does).
- The file name is `orders.csv` without a date, as the revision asks.

## Open questions

- Should text fields that start with `=`, `+`, `-` or `@` be neutralised against spreadsheet formula injection? The revision asks for plain quoting only, so this is recorded as a known limit. The reviewer may still ask for it.
- The revision says the orders page already shows this total, but `ordersPage` in `src/orders/pages.ts` shows no total today. Should the orders page show totals as well (a change beyond the ticket), or is the file the only place for them? The draft changes only the link on the orders page.
- Should an order with no lines show the shipping amount (`7.50`) as its total, as `orderTotals` computes, or an empty field? The draft follows `orderTotals`; a draft order with no lines is rare.
