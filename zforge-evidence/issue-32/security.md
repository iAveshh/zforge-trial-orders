# Security review (issue-32, returns report)

Scan performed by reading the diff against `origin/main` (`git diff origin/main...HEAD`) by hand. `/security-review` was not run.

Changed code: src/reports/store.ts (new `returnsReport` query and `buildReturnsRows`), src/reports/routes.ts (new `GET /reports/returns`), src/web/layout.ts (one navigation link), test/returns-report.test.ts. No dependency, migration or configuration change.

- Injection (SQL): the new query in `returnsReport` takes no input; it has no interpolated or user-supplied values. Result: none found.
- Injection (HTML/XSS): product code and name are written with the `html` template in src/reports/routes.ts, which escapes every value (src/web/html.ts). The refund uses `formatCents`. Result: none found.
- Authorization and authentication: the new route has no access check. Neither the new route nor the stock report route, as written in src/reports/routes.ts, has an access check, so the new page follows that existing pattern. The report exposes product names, returned quantities and refund amounts to anyone who can reach the app. Result: no new exposure beyond the existing pages; flagged for the human reviewer as a property of the app, not of this change.
- Secrets in code or logs: no secret, token, credential or environment value is added in the diff. No logging is added. Result: none found.
- Dependencies: no package or lock file change in the diff. Result: none.
- Unsafe deserialization or command execution: no deserialization, `eval`, shell or child-process call is added. Result: none found.
- Data writes: the report only reads (`SELECT`); acceptance criterion 8 and its test check that loading the report writes nothing. Result: none found.

Conclusion: no security issue found in this change.
