# Security review: issue-40 warehouses table and API

Scan performed: yes. Read by hand from `git diff origin/main...HEAD` (db/migrations/007_warehouses.sql, src/warehouses/store.ts, src/warehouses/routes.ts, src/app.ts, test/warehouses.test.ts, docs/api.md). `/security-review` was not called.

- Injection: the SQL statements in `src/warehouses/store.ts` use bound parameters (`$1`, `$2`); the list query takes no input. The migration has only literal values. Result: no injection path.
- Authorization and authentication: the app has no auth layer. The POST route passes through the same Origin check as the other POST routes (`isForeign` in `src/app.ts`, applied to every POST before the body is read). The GET route is read-only like the other GET routes. The change adds no new auth path. Result: no change in exposure beyond the existing model; the warehouse list and create routes are open like the customer routes, which the human reviewer should note.
- Secrets in code or logs: no secrets, tokens or environment values in the diff. The error logging path in `src/app.ts` is unchanged. Result: none found.
- Dependency changes: no `package.json` or lock file change in the diff. Result: none.
- Unsafe deserialization: the body is read by the existing `readFields` JSON path and validated by `readText` (must be a string, trimmed, required, at most 100 characters, no NUL character). Result: no unsafe deserialization.
- Command execution: none added. Result: none.
- Input validation and abuse: name and city are capped at 100 characters, and the body size limit is the existing 102,400 bytes. Result: bounded.
- Data exposure: the list returns id, name and city only. Result: no extra fields.

Findings: none that block the change.
