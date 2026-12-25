# Security review of issue-99 (medium tier)

Scan performed: yes. Read by hand: git diff origin/main (src, db, invoice-service tests, docs). The /security-review command was not used.

- Injection: the new SQL in src/orders/store.ts (invoiceShippingByOrder) and src/invoices/store.ts (INSERT with shipping_cents, COLUMNS) uses bound parameters ($1::int[], $1..$7). The order ids come from the database, not from the request string. Result: no injection.
- Authorization and authentication: the order list and order page routes keep their existing account checks (customerOf(account), isCustomer). No route, role or session code changed. Result: unchanged.
- Secrets in code or logs: no secret, token or environment value in the diff. Result: none found.
- Dependencies: no package.json, lockfile or requirements change in the diff. Result: no change.
- Unsafe deserialization and command execution: no new parse of untrusted data, no eval, no shell. The changed JSON in test-data/pricing-cases.json and the invoice service test only. Result: none found.
- Money handling: totals are integer cents; the migration default 750 keeps stored invoices exact; payInvoice still charges the stored invoice total. Result: consistent with spec.

Findings: none.
