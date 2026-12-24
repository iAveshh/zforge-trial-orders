# Security review: issue-40 warehouses table and API

Scan performed: yes. Read by hand from `git diff origin/main...HEAD` (db/migrations/007_warehouses.sql, src/warehouses/store.ts, src/warehouses/routes.ts, src/app.ts, test/warehouses.test.ts, docs/api.md). `/security-review` was not called.

- Injection: the two SQL statements in `src/warehouses/store.ts` use bound parameters (`$1`, `$2`); the list query has no input. The migration has only literal values. Result: no injection path.
- Authorization and authentication: the app has no auth layer; the new POST route is covered by the same `isForeign` Origin check in `src/app.ts` as the other POST routes, and the GET route is read-only like the other GET routes. The change adds no new auth path. Result: no change in exposure beyond the existing model; noted for the human reviewer that the warehouse list and create routes are open like the customer routes.
- Secrets in code or logs: no secrets, tokens or environment values in the diff. The error logging path in `src/app.ts` is unchanged. Result: none found.
- Dependency changes: no `package.json` or lock file change in the diff. Result: none.
- Unsafe deserialization: the request body is read with the existing `readFields` JSON path and validated by `readText` (type, trimmed, length 1 to 100). Result: no unsafe deserialization.
- Command execution: none added. Result: none.
- Input validation and abuse: names and cities are capped at 100 characters, and the body size limit is the existing 102,400 bytes. Result: bounded.
- Data exposure: the list returns id, name and city only. Result: no extra fields.

Findings: none that block the change.
