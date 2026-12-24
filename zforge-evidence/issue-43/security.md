# Security review: transfers (issue-43)

Scan performed. Read by hand: the diff against origin/main (`src/transfers/input.ts`, `src/transfers/routes.ts`, `src/transfers/store.ts`, the route line in `src/app.ts`, the docs). The `/security-review` command was not used.

- Injection: every query in `src/transfers/store.ts` uses bound parameters (`$1`, `$2`, `$3`). The ids and quantity are checked as whole numbers in range before any query. No string is built into SQL. Result: no issue.
- Authorization and authentication: the route is registered through the same router as the other `POST /api/*` routes, so it gets the same origin, body-size and error handling. The change adds no new auth path and does not bypass any existing check. Result: no new exposure; it inherits the router's checks.
- Secrets in code or logs: no secret, token or environment value is added. The error messages name the product code, the warehouse name and a count, all data the API already returns elsewhere. The test output's stderr lines come from existing error logging for the invoice and health checks, not from this change. Result: no issue.
- Dependency changes: none. `package.json` and the lock file are not in the diff. Result: no issue.
- Unsafe deserialization or command execution: the body is read by the existing JSON helper and each field passes `readWhole`. No `eval`, no child process, no dynamic require. Result: no issue.
- Data integrity (not a listed item, noted because it bears on stock counts): all writes run in one transaction, rows are locked in ascending warehouse id order, the source is checked before the move, and the destination is capped at 1,000,000. Result: no issue found.

Findings: none. No code change was needed.
