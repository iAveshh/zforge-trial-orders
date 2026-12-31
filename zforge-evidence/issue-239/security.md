# Security review: warehouse city and phone update

Scan performed. I read the diff against `main` by hand. Changed code files: `docs/api.md`, `src/app.ts`, `src/http/router.ts`, `src/warehouses/routes.ts`, `src/warehouses/store.ts`, `test/staff-session.test.ts`, `test/warehouse-update.test.ts`.

- **Injection:** the update runs one `UPDATE` with bound parameters for id, city and phone. The id comes from the route and is checked as a positive whole number. Nothing is concatenated into SQL. Result: no issue.
- **Access rules (who may call):** the new PUT route refuses every account that is not an admin with 403 `not_allowed`, before the city and phone are checked. The route has no customer flag, so the access rule refuses customers too. Tests cover staff and customer sessions. Result: no issue.
- **Authentication:** the route sits behind the same session check as the other routes; no open route was added. Result: no issue.
- **Origin check:** the foreign-origin refusal now applies to PUT as well as POST. A PUT with no `Origin` header is not refused, as for POST. Result: no issue.
- **Secrets in code or logs:** no secret, token or environment value is added. The new code writes no log line; city and phone are not logged. The test file uses fixture passwords, as the existing tests do. Result: no issue.
- **Dependencies:** no package file, lock file or dependency changed. Result: no issue.
- **Unsafe deserialization:** the body is read by the existing JSON reader and checked by the field rules (type, length, required). Result: no issue.
- **Command execution:** none added. Result: no issue.
- **Data exposure:** the answer has the same fields as the single-warehouse read. No new field exposes anything beyond what that read already shows. Result: no issue.

Findings open: none.
