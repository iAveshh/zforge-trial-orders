Security: scan performed by reading the diff against `main` by hand; `/security-review` was not run.

- Injection: the note is stored and read with placeholder parameters (`$1`, `$2`). On the page it is escaped by the `html` helper in `src/web/html.ts`, which escapes `&`, `<`, `>`, `"` and `'`, so it cannot break out of the text or the `value="..."` attribute. A test shows markup as text. Result: no issue.
- Access control: the note route is refused to customer accounts, the same as the customer page; the spec limits both to staff. Tests in `test/access-customer.test.ts` check that a customer gets 403 on the page and the note route and that the note stays unchanged. Result: no issue.
- Authentication: no change to sign-in, sessions or tokens. Result: no issue.
- Secrets in code or logs: no secret, token or environment value is added. Result: no issue.
- Dependency changes: none; `package.json` and the lock file are not in the diff. Result: no issue.
- Unsafe deserialization or command execution: none added. Result: no issue.
- Data exposure: the note is read only by the customer page and the note route (checked by grep of `src/`: no `RETURNING *`, and the customer column list used by the other customer answers does not include the note). Two CSV exports could carry customer data: the orders export (`/api/orders.csv`), which the customer-account test in `test/access-customer.test.ts` checks, using that customer's own placed order; and the returns report (`/api/reports/returns.csv`), which has one row per product and no customer data. The GET sweep in `test/customer-note.test.ts` checks the JSON and page answers, but its holder customer has no orders or returns, so it does not prove the CSV exports are clean. Result: no issue.
