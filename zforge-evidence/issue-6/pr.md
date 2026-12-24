# Export orders as CSV

## Why

The bookkeeper copies the orders into a table every month. One download with all orders replaces that copy.

## What changed

- `GET /api/orders.csv` returns every order as the file `orders.csv`, newest first, with the head line `order,customer,status,created,delivery,total`. Rows end with CRLF.
- The `total` column is the order total computed the way invoicing computes it (`orderTotals`, shipping included), filled for every order, including orders without an invoice. It is written as `NNN.NN`. The export reads the order summaries and all order lines in two queries.
- Dates are written as `YYYY-MM-DD`; an empty delivery date is an empty field.
- Fields are quoted per RFC 4180 when they contain a comma, a double quote or a line break. Other fields are written unchanged.
- The orders page has a "Download CSV" link to the file.
- The router has a reply kind for raw text with a content type and an optional attachment file name; the existing JSON and HTML replies are unchanged.
- `docs/api.md` documents the export under Orders.

## How verified

- AC1: test/orders-csv.test.ts, "is sent as an attachment named orders.csv" - passed
- AC2: test/orders-csv.test.ts, "has the header, CRLF line endings and six fields on every row" - passed
- AC3: test/orders-csv.test.ts, "has one row per order, in the order of the orders list" - passed
- AC4: test/orders-csv.test.ts, "writes the created date, the status and the delivery date" - passed
- AC5: test/orders-csv.test.ts, "writes each total with shipping, and the invoice total for an invoiced order" - passed
- AC6: test/orders-csv.test.ts, "writes each total with shipping, and the invoice total for an invoiced order" (the draft order with no lines is 7.50) and "has one row per order, newest first, with the totals" (`totalCents: 750` for the draft) - passed
- AC7: test/orders-csv.test.ts, "writes each total with shipping, and the invoice total for an invoiced order" - passed
- AC8: test/orders-csv.test.ts, "quotes a comma, a quote, a carriage return and a line feed", "parses back the tricky values" and "quotes a customer name with a comma, quotes and a line break, and reads it back" - passed
- AC9: test/orders-csv.test.ts, "answers only the header for an empty database" - passed
- AC10: test/orders.test.ts, "links the CSV export from the orders list" - passed
- AC11: test/orders-csv.test.ts, "documents the CSV export in the Orders section" - passed
- AC12: `bash scripts/test.sh && npm run build` recorded by the workflow with exit 0 (120 of 120 tests in the test output, 12 of 12 test files); a later run after a small cleanup commit showed 120 of 120 with no error output, and its exit code was not captured - passed

Test and build run: 12 test files and 120 tests passed in the workflow record. Security review: a manual review with a pattern scan and a read of the changed files (see security.md). Review: `/code-review` and `/simplify` (see review.md).

Not verified: opening the CSV in a spreadsheet application (not run here, so the formula-cell behaviour of customer names is not checked by a person); the `/security-review` skill was not available in this run, so the security review is manual.

## Risk and rollback

Adds one route, one link, one small module and a reply kind in the router; no schema change, no migration. Reverting the commit removes the endpoint and the link.

Open for the human reviewer:
- The `total` column includes cancelled orders and draft orders with no lines (7.50 of shipping). The spec states that every order is exported. The file has no column that marks an unbilled order; whether it needs one is a decision for the reviewer.
- Customer names beginning with `=`, `+`, `-` or `@` are written unchanged, so a spreadsheet may evaluate them as formulas. The requester asked for plain quoting only.
- The export has no authentication, the same as the other routes of the app.

## Out of scope

Exporting a single order or order line; exporting lines, invoices, customers or products; filters, paging or date ranges; protection against spreadsheet formula injection; any change to how totals are stored or calculated.
