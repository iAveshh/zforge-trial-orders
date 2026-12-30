# Security review of the customer note (issue 225)

Scan performed. The diff against `origin/main` was read by hand.

- **Injection:** the note is saved and read with parameterised SQL (`$1`, `$2`). The page shows the note through the escaping template, and the input `value` attribute is escaped too. Result: no injection path found; markup is shown as text (tested).
- **Authorization and authentication:** the new route `POST /customers/:id/note` is a change, so customer accounts are refused on it (tested in `test/access-customer.test.ts`). Staff and admin may use it, as they can already change the customer price list. Result: as specified.
- **Secrets in code or logs:** no secret, token or environment value is added. The note is not logged. Result: none found.
- **Data exposure:** the note is read only by the staff customer page; the customer list, the JSON answers, the CSV export and the import do not select it. The customer-reachable routes do not select the customer row (no `c.*` or `SELECT *` in `src/`). Result: no exposure found.
- **Dependency changes:** none (no change to `package.json` or the lock file in the diff). Result: none.
- **Unsafe deserialization or command execution:** none added. Result: none.
- **Cross-site request forgery:** the app has no form tokens (no `csrf` in `src/`); the session cookie is `SameSite=Lax`, which stops browsers from sending it on cross-site POSTs. The new form follows the same pattern as the existing forms. Result: no new exposure beyond the existing pattern; noted for the human reviewer, not changed here.
