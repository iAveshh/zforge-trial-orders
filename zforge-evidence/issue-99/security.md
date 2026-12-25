# Security review of issue-99 (free shipping)

Scan performed: yes. Read `git diff origin/main...HEAD` in full (src, the migration `db/migrations/018_invoice_shipping.sql`, invoice-service tests, docs, test data) and checked each item below.

- Injection (SQL): the new shipping query in `src/orders/store.ts` is parameterised (`ANY($1::int[])`) and takes order ids from orders already loaded for the request. The migration has fixed SQL only (an `ALTER TABLE` adding a column with a default, and an `UPDATE` joining invoices to order lines) and takes no user input. Result: no injection.
- Injection (HTML): the new Shipping rows in `src/orders/pages.ts` and `src/invoices/pages.ts` render a formatted number inside the existing `html` template helper. Result: no unescaped user input.
- Authorization: [REDACTED]'s rights to the order before it reads the invoice shipping. The order list is still limited to the caller's own orders for a customer. The new shipping query returns only an order id and a shipping amount. No route, role check or gate changed. Result: no new exposure.
- Authentication: no change to sign-in, sessions or accounts in this diff. Result: not affected.
- Secrets: no secrets, tokens, credentials or environment values in the diff; the new test files use fixed fixture data. Result: none found.
- Logging: the diff adds no log lines. Result: nothing new is logged.
- Dependencies: `package.json` and the lock files are not in the diff. Result: no dependency change.
- Unsafe deserialisation or command execution: none added. The invoice service request now carries a shipping number computed by the server or read from the stored invoice, not from user input. Result: none.
- Money integrity: payment still charges the invoice total; the shipping the invoice service returns is checked against the local totals, so a different figure is refused. Result: as before.

No vulnerability found. No code changed in this run.
