# Export orders as CSV

## Why

The bookkeeper copies the orders into a table every month. One download with all orders replaces that copy.

## What changed

Planned, not built yet: a `GET /api/orders.csv` endpoint that returns all orders as `orders.csv`, newest first, with the head line `order,customer,status,created,delivery,total`; the total is the order total that invoicing computes (shipping included), filled for every order, including those without an invoice; fields are quoted per RFC 4180 and not otherwise changed; a "Download CSV" link on the orders page; the endpoint documented in `docs/api.md`.

## How verified

Not built yet. The plan is to add tests for the endpoint, the CSV escaping, the money formatting and the match with invoice totals, then run `bash scripts/test.sh` and `npm run build`. zforge-verify rewrites this section with the results.

## Risk and rollback

Adds one route, one link and one small module; no schema change. Reverting the commit removes the endpoint and the link. The file carries customer names, so spreadsheet formula characters are a known limit (no apostrophe prefix, by the requester's choice), recorded as an open question in the spec.

## Out of scope

Exporting a single order or order line; exporting lines, invoices, customers or products; filters, paging or date ranges; protection against spreadsheet formula injection.
