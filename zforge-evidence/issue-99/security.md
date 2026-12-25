Security review of issue-99 (free shipping over 100), verify stage. Scan performed: yes, by reading `git diff origin/main...HEAD` (src/pricing, src/invoices, src/orders, db/migrations/017_invoice_shipping.sql, invoice-service tests, test-data, docs).

- Injection (SQL): the new query `invoiceShippingByOrder` in `src/orders/store.ts` uses a parameter (`order_id = ANY($1::int[])`) with ids from the database and the route; no string concatenation. Result: no issue.
- Injection (HTML): the new Shipping rows in `src/orders/pages.ts` and `src/invoices/pages.ts` print `formatCents` of an integer taken from the database or from the pricing rule; the value is never user text. Result: no issue.
- Authorization: [REDACTED], as before). No new route and no change to access checks. Result: no issue; existing tests `test/access-customer.test.ts` and `test/access-ownership.test.ts` still pass.
- Authentication: no change to sign-in, sessions or cookies. Result: no issue.
- Secrets in code or logs: no secret, token or environment value added; the changed files contain none. Result: no issue.
- Dependency changes: no change to package.json, lock files or the Python requirements. Result: no issue.
- Unsafe deserialization or command execution: no new parsing of untrusted input and no new process execution. The invoice service request now carries `shipping_cents` as a computed integer (`createInvoice`) or a stored integer (`printableInvoice`). Result: no issue.
- Money integrity: the migration default (750) keeps existing invoices at their saved charge; payments charge the invoice total, unchanged. Result: no issue.

Conclusion: no security finding in this change.
