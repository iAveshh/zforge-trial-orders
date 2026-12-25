# Security review

Scan performed. Read `git diff origin/main...HEAD` for the source and test files of this change, by hand.

- Injection (SQL, HTML, header): the `status` query value is compared against the fixed `STATUSES` list and never placed in SQL or in the page as typed. Links put only fixed status words and the sort key from `parseSort` into `href`. The `html` template escapes the rest. Result: no injection path found.
- Access checks (who may call the route): the route still allows customer accounts and it stays read-only. The customer scope function runs before the status filter, so a customer's list is still limited to its own orders. Covered by the customer test. Result: no widening of access.
- Authentication: no change to sign-in, sessions or cookies. Result: not affected.
- Secrets in code or logs: no secret, token or environment value added to code, tests, logs or evidence. Result: none found.
- Dependency changes: none. `package.json` and the lock file are not in the diff. Result: none.
- Unsafe deserialization or command execution: none added. Result: none found.
- Data writes: none. The change reads and filters only. Result: no new write path.
- API and CSV: unchanged, verified by the characterisation tests for criterion 7. Result: no change in exposed data.

Result: no security finding for this change.
