# Security review of issue-99 (free shipping)

Scan performed: yes. Read `git diff main...HEAD` in full (src, migration, invoice-service tests, docs, test data) and checked each item below.

- Injection (SQL): new query in `src/orders/store.ts` `invoiceShippingByOrder` is parameterised (`ANY($1::int[])`) and takes order ids from the already-loaded orders. The migration `018_invoice_shipping.sql` is a fixed `ALTER TABLE ... ADD COLUMN ... DEFAULT 750`. Result: no injection.
- Injection (HTML): new Shipping rows in `src/orders/pages.ts` and `src/invoices/pages.ts` render `formatCents(...)` of a number inside the existing `html` template helper. Result: no unescaped user input.
- Authorization: [REDACTED], customerOf(account))` scopes the list; the order page loads the order before reading its invoice shipping). The new invoice-shipping query returns only `order_id` and `shipping_cents`. No route, role check or gate changed. Result: no new exposure.
- Authentication: no change to sign-in, sessions or accounts in this diff. Result: not affected.
- Secrets: no secrets, tokens, credentials or environment values in the diff; the new test files use fixed fixture data. Result: none found.
- Logging: no new log lines in the diff. Result: nothing logged that was not logged before.
- Dependencies: `package.json` and lock files are not in the diff. Result: no dependency change.
- Unsafe deserialisation or command execution: none added. The invoice service request now carries a `shipping_cents` number from the server's own computation or the stored invoice, not from user input. Result: none.
- Money integrity: payments charge `invoice.totalCents` (unchanged); the invoice service request shipping is checked against the local totals (`checkSameTotals`). Result: a wrong shipping from the service would be refused, as before.

No vulnerability found. No code changed in this run.
