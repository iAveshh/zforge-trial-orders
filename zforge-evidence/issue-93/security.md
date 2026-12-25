# Security review of issue-93 (invoice state in the order list)

Scan performed. Read by hand the diff against origin/main (`src/orders/routes.ts`, `src/orders/pages.ts`, `src/orders/sort.ts`, and the tests). No tool scanner was run.

- Injection (SQL): the one new query is `SELECT order_id, status FROM invoices WHERE order_id = ANY($1::int[])` with the ids passed as a bound parameter. No string concatenation. Result: no injection.
- Injection (HTML): `invoiceState` is one of `none`, `open`, `paid` from server code, and it is rendered in the same template as the other plain-text cells. Result: no new unescaped user input.
- Authorization: [REDACTED], and only the ids of that filtered list are sent to the invoice query. A customer's page never loads another customer's invoice state. Covered by the AC9 test. Result: no new access.
- Authentication: the route and its access rule are unchanged. Result: no change.
- Secrets in code or logs: the diff adds no secret, token, password or environment value, and adds no log line. Result: none found.
- Dependencies: no change to `package.json`, lock files or imports of new packages (the diff touches no dependency manifest). Result: no new dependency.
- Unsafe deserialization or command execution: none added. The row value is cast to the status union from the database column; it is only used as display text and as a map value. Result: none.
- Data exposure in the JSON API and CSV: both are unchanged (AC6); the state is not added to `listOrders`. Result: no exposure.

Conclusion: no security finding in this change.
