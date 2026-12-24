# Security review (issue-32, returns report)

Scan performed: read of `git diff origin/main...HEAD` for src/reports/store.ts, src/reports/routes.ts, src/web/layout.ts and test/returns-report.test.ts, by hand (no `/security-review`).

- Injection: the new SQL in `returnsReport` takes no request input; it is a fixed query with no interpolation. Result: no issue.
- Output encoding: the page uses the existing `html` template helper, which escapes product code and name the same way as the stock report. Result: no issue.
- Authorization and authentication: the app has no auth layer on any route (no session, auth or cookie code under src). The new route is read-only and follows the stock report's pattern. Result: no change in exposure; note that the report shows product names, refund amounts and return counts to any caller that can reach the app, as the existing reports already do.
- Secrets in code or logs: none added. Result: no issue.
- Dependency changes: none (no package.json or lockfile change in the diff). Result: no issue.
- Unsafe deserialization or command execution: none. Result: no issue.
- Writes: the report only reads (test "changes no return, product, stock or invoice rows" covers this). Result: no issue.

Result: no security findings.
