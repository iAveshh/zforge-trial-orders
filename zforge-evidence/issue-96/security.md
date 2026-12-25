# Security review of issue-96 (discount code on orders)

Scan performed. Read by hand from `git diff origin/main...HEAD`; `/security-review` was not run.

- Injection: the code is bound as a query parameter (`$3`) in `src/orders/store.ts`; no string concatenation of user input into SQL. Result: no issue.
- Output encoding (XSS): the code is rendered on the order page with the `html` tagged template (`src/web/html.ts`), which renders interpolated values through `render`, the same path as the existing `note` field. The form input is a plain `<input maxlength="20">` with no raw HTML. Result: no issue.
- Input validation: the reader enforces `max: 20` on the server for both the JSON body and the HTML form POST, so a longer value is refused, not truncated. Result: no issue.
- Authorization and authentication: no route, role or session check is added or changed. The new field is set only through the existing create routes, which keep their checks. The order page is shared with customers, who see the code only on their own orders, as with the rest of the page (the spec records this as an assumption). Result: no change to access rules.
- Secrets and logging: no secret, token or environment value is added, and no new log line is written. Result: no issue.
- Dependencies: no package or lockfile change in the diff. Result: none.
- Unsafe deserialization and command execution: none added; the migration is a fixed `ALTER TABLE ... ADD COLUMN`. Result: none.
- Data exposure: the code is returned only in order answers that already return the order; the CSV export and e-mails are unchanged. Result: no new exposure.

Findings: none.
