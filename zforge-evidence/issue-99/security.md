Scan performed: yes. Read by hand: `git diff main...HEAD` (src, db, docs, test-data, invoice-service tests). The `/security-review` command was not used.

- Injection: the new SQL in `src/orders/store.ts` (`invoiceShippingByOrder`) and `src/invoices/store.ts` (the INSERT with `shipping_cents`, and `COLUMNS`) uses bound parameters (`$1::int[]`, `$1` to `$7`). The order ids come from the database, not from the request. Result: no injection.
- Authorization and authentication: the order list and order page routes keep their account checks (`customerOf(account)`, `isCustomer`). No route, role, session or access-gate code changed. Result: unchanged.
- Secrets in code or logs: no secret, token, password or environment value in the diff. The changed code adds no log line. Result: none found.
- Dependencies: no `package.json`, lock file or Python requirements change in the diff. Result: no change.
- Unsafe deserialization and command execution: no new parse of untrusted input, no `eval`, no shell, no new file access. The changed JSON is `test-data/pricing-cases.json`, read by the tests. Result: none found.
- Money handling: totals are integer cents; the stored invoice shipping keeps invoices made before the change exact (default 750); `payInvoice` still charges the stored invoice total. Result: consistent with the spec.

Findings: none.
