# Security review

scan performed

Reviewed the diff against origin/main by reading it: src/pricing/totals.ts, src/pricing/price.ts, README.md, docs/api.md, and the test files test/totals.test.ts, test/orders.test.ts and test/orders-csv.test.ts.

- Injection (SQL, shell, HTML, CSV): no new input is read and no query, shell command or template is added. The only code change is a conditional on the line count of an already-loaded order. The CSV and page output paths are unchanged apart from the numeric value (0 instead of 750 for an order without lines). Result: no issue.
- Authorization and authentication: no route, middleware, session or role check is touched. Result: no change in access.
- Secrets in code or logs: no secret, token or environment value is added, printed or logged. The test additions assert only amounts. Result: no issue.
- Dependency changes: package.json and lock files are not in the diff. Result: no change.
- Unsafe deserialization or command execution: none added. Result: no issue.
- Data integrity: invoices store their own totals and are not recalculated; placed and shipped orders always have lines, so their totals are unchanged. Result: no issue.

Open note (not a vulnerability): src/invoices/store.ts sends `SHIPPING_CENTS` unconditionally to the invoice service. It is unreachable with this change, because an order without lines cannot be placed or invoiced (see review.md).
