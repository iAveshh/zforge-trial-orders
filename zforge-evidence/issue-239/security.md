# Security review: warehouse city and phone update

Scan performed. The diff against the default branch was read by hand. Changed files: `docs/api.md`, `src/app.ts`, `src/http/router.ts`, `src/warehouses/routes.ts`, `src/warehouses/store.ts`, `test/staff-session.test.ts`, `test/warehouse-update.test.ts`.

- **Injection:** the update runs one `UPDATE` with bound parameters for the id, city and phone. The id comes from the router and is checked as a positive whole number. Nothing is concatenated into SQL. Result: no issue.
- **Authorization:[REDACTED], so staff accounts are refused too. The route has no customer flag, so the access rule refuses customers. The origin check now also covers PUT. Result: no issue.
- **Origin check:** a PUT that names another site is refused with 403 `foreign_origin`. A PUT with no `Origin` header is not refused, the same as a POST. Browsers send `Origin` on cross-site PUT requests, and the session cookie is `SameSite=Lax`, so this is acceptable. Result: no issue.
- **Secrets in code or logs:** no secret, token or environment value is added. The new code writes no log line. The city and phone are not logged. Result: no issue.
- **Dependencies:** no package file, lock file or dependency changed. Result: no issue.
- **Unsafe deserialization:** the body is read by the existing JSON reader and checked by the field rules (length, type, required). Result: no issue.
- **Command execution:** none added. Result: no issue.
- **Data exposure:** the answer has the same fields as the single-warehouse read. No new field exposes anything. Result: no issue.

Findings open: none.
