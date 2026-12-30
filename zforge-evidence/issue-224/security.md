# Security review: read one warehouse over the API

scan performed

Read against the base branch: `src/warehouses/routes.ts`, `src/warehouses/store.ts`, `test/warehouse-by-id.test.ts`, `docs/api.md`.

- Injection: the lookup is `SELECT ... WHERE id = $1` with the id as a parameter. Result: no injection. The id comes from the router, which accepts only whole numbers without leading zeros.
- Authorization: [REDACTED], so the app's default rule applies. Tests show customer accounts get 403 `not_allowed` and signed-out requests get 401. Result: no change in who may read. Admin and staff may read.
- Authentication: no change to sign-in, sessions or cookies. Result: nothing to report.
- Secrets in code or logs: no secret, token or environment value is added. The new code writes no log line. Result: nothing to report.
- Data exposure: the answer is the warehouse row, which is the same data `GET /api/warehouses` already returns to the same accounts. Result: no new data exposed.
- Dependencies: no change to `package.json` or the lock file. Result: nothing to report.
- Unsafe deserialization or command execution: none added. Result: nothing to report.
