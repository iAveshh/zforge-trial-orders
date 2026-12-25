# Security review: issue-95, show the number of orders in each status

Scan performed. Scope: the diff against `main` (`src/orders/pages.ts`, `src/orders/routes.ts`, `src/orders/status.ts`, `test/orders-status-counts.test.ts`).

- Injection (SQL, HTML, command): no new query and no new input. The counts are numbers computed in memory from the existing scoped list. They are written through the `html` template, and the labels are the fixed `STATUSES` strings. Result: no issue.
- Authorization: [REDACTED], customerOf(account))`, the same scoped list the table uses. The route guards are unchanged. Customer tests check that each customer sees only the counts of its own orders. Result: no issue.
- Authentication: no change to sign-in, sessions or cookies. Result: no issue.
- Secrets in code or logs: no secret, token or environment value is added. The test file uses fixed fixture emails and the password `customer-secret` for test accounts only. Result: no issue.
- Dependencies: none added or changed in `package.json` or the lock file. Result: no issue.
- Unsafe deserialization and command execution: none introduced. Result: no issue.
- Information exposure: the counts reveal only the number of orders the viewer may already list. Result: no issue.

Conclusion: no security finding.
