# Export orders as CSV

## Why
The bookkeeper copies every month's order figures by hand from the system into a table, which is slow and error-prone. There was no way to get all orders out in one file.

## What changed
- New endpoint `GET /api/orders.csv` returns every order as one file named `orders.csv`, newest first (same order as `GET /api/orders`), with the header `order,customer,status,created,delivery,total`.
- Dates are written as `YYYY-MM-DD`; an empty delivery date is an empty field. Amounts are written as `NNN.NN`.
- The `total` column is the order total computed with `orderTotals` over the order's stored lines, shipping included, for every order (invoiced or not). For an invoiced order it equals the invoice total.
- Fields with a comma, a double quote or a line break are quoted per RFC 4180; other fields are written unchanged.
- The orders page has a "Download CSV" link to the endpoint.
- The text reply kind was added to the router and the server reply code; the existing `json` and `page` replies are unchanged.
- `docs/api.md` documents the endpoint under Orders.
- Files: `src/orders/csv.ts` (new), `src/orders/store.ts`, `src/orders/routes.ts`, `src/orders/pages.ts`, `src/http/router.ts`, `src/app.ts`, `docs/api.md`, `test/orders-csv.test.ts` (new), `test/orders.test.ts`.

## How verified
Automated tests: `bash scripts/test.sh` ran the type check, then vitest (120 tests in 12 files, all passed), then pytest on the invoice service (20 tests, all passed). `npm run build` succeeded (see the recorded test output).

Acceptance criteria (test file and test name, in `test/orders-csv.test.ts` unless stated):
- AC1: `GET /api/orders.csv` > with orders > "is sent as an attachment named orders.csv" - passed
- AC2: `GET /api/orders.csv` > with orders > "has the header, CRLF line endings and six fields on every row" - passed
- AC3: "order export rows" > "has one row per order, newest first, with the totals" and `GET /api/orders.csv` > with orders > "has one row per order, in the order of the orders list" - passed
- AC4: `GET /api/orders.csv` > with orders > "writes the created date, the status and the delivery date" - passed
- AC5: `GET /api/orders.csv` > with orders > "writes each total with shipping, and the invoice total for an invoiced order" - passed
- AC6: "order export rows" > "has one row per order, newest first, with the totals" (the draft order with no lines totals 750) and "writes each total with shipping, and the invoice total for an invoiced order" (a row totals 7.50) - passed
- AC7: "writes each total with shipping, and the invoice total for an invoiced order" - passed
- AC8: "csv" > "quotes a comma, a quote, a carriage return and a line feed", `GET /api/orders.csv` > with orders > "quotes a customer name with a comma, quotes and a line break, and reads it back" and "writes a customer name that starts with = unchanged" - passed
- AC9: `GET /api/orders.csv` > "answers only the header for an empty database" - passed
- AC10: `test/orders.test.ts` > "order pages" > "links the CSV export from the orders list" - passed
- AC11: "API documentation" > "documents the CSV export in the Orders section" - passed
- AC12: the full test run and `npm run build` - passed

Not verified:
- No spreadsheet program opened the file; the round trip uses the test's own RFC 4180 parser.
- The download link was not clicked in a browser.
- No load test: the export reads all orders and all lines in two queries, not paged.
- `/code-review`, `/simplify` and `/security-review` were not run in this verify run. In an earlier run `/code-review` and `/security-review` were denied by the permission mode, and `/simplify` launched but its agents did not run. The security review is a manual reading of the diff against main, recorded in `security.md`; the review is a manual reading too, recorded in `review.md`.

## Risk and rollback
- Spreadsheet formula injection is not mitigated. Text such as a leading `=` is written unchanged, as the agreed revision requires. Open for the human reviewer.
- The endpoint has no authentication, like the rest of the app. It exposes all orders and customer names to anyone who can reach the server. Open for the human reviewer.
- Totals of unbilled orders (draft, cancelled, or no lines at 7.50) can be read as billable; the file has no column that marks them. Open for the human reviewer.
- Rollback: revert the commit. The change adds one route, one link and one module; no data or schema changes.

## Out of scope
- Exporting single order lines, invoices, customers or products as separate files.
- Filtering, paging or date ranges on the export.
- Showing totals on the orders page.
- Protecting spreadsheet programs from formulas in cell text.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
