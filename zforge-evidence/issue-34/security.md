# Security review: issue-34 (price lists)

Scan performed: yes. Read by hand the diff against `origin/main` (`src/price-lists/*`, `src/customers/*`, `src/app.ts`, `db/migrations/006_price_lists.sql`, `docs/api.md`, tests).

- Injection: all new SQL uses parameter placeholders (`$1`, `$2`, `$3`). The `lower(name)` unique index and `ON CONFLICT (lower(name))` use no user input in the SQL text. Result: no injection found.
- Authorization and authentication: the new calls follow the existing `/api/` pattern. They pass through the shared router, which runs the same `Origin` check (`foreign_origin`) and body-size check (`too_large`) as the other POST calls. The app has no per-user authorization in the existing calls, and this change adds none, so none is relied on. Result: no new gap relative to the existing calls; the lack of authorization in the app generally is pre-existing and out of scope.
- Secrets in code or logs: none added. No new logging. Result: none found.
- Dependency changes: none. `package.json` and the lock file are not in the diff. Result: no change.
- Unsafe deserialization or command execution: input is read through `readText` and `readWhole`, with the JSON body parsed by the existing router. No `eval`, no shell, no dynamic code. Result: none found.
- Input bounds: names are trimmed and limited to 200 characters and refused with a zero byte. Prices are limited to 0..10000000 in both the API and the database `CHECK`. Ids are limited to 1..MAX_ID before the database is queried. Result: as specified.

Conclusion: no security finding in this change.
