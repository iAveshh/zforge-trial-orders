# Security review: show the order counts per status (issue-95)

Scan performed. The diff of this branch against `main` was read by hand, together with the current `src/orders/pages.ts` and `src/orders/routes.ts`.

- Injection: the count line is built from the fixed `STATUSES` list and from numbers the server computes. It goes through the `html` template like every other value. No SQL is added or changed. Result: no injection path.
- Authorization: [REDACTED], customerOf(account))`, the same scoped list the table already uses, before the status filter, the sort and the paging. A customer's counts cover only that customer's orders; the two-customer tests check this. Result: no new access, no new query.
- Authentication: no route, session, sign-in or cookie code is changed. Result: not affected.
- Secrets in code, logs or evidence: no secret, token or environment value is added. Result: none found.
- Dependency changes: none. `package.json` and the lock file are not in this change. Result: none.
- Unsafe deserialization or command execution: none added. Result: none found.
- Data exposure: the new line shows only counts. The JSON API (`/api/orders`), the CSV export and the order pages are not changed by this change. Result: no new exposure.

Conclusion: no security finding.
