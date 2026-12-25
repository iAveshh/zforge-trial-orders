## Security review of issue-97: delivery note on orders

Scan performed. I read `git diff origin/main` myself (no `/security-review`). Files examined: `src/orders/input.ts`, `src/orders/store.ts`, `src/orders/routes.ts`, `src/orders/pages.ts`, `db/migrations/019_delivery_note.sql`, `docs/api.md`, and the tests that cover them.

## Items

- **Injection (SQL):** scan performed. The new value reaches SQL only as a bound parameter (`$3` in `createOrder`). The `getOrder` query for `delivery_note` has no user input in it. Result: no injection path.
- **Injection (HTML / cross-site scripting):** scan performed. The order page prints `order.deliveryNote` through the same template escaping as the existing `note` field. A test checks that `<b>` is shown as `&lt;b&gt;`. Result: escaped; no unescaped output added.
- **Authorization and authentication:** scan performed. The change adds a field to the existing create handler, behind the existing access gate. No route, role check or session rule is added or changed. Result: no change in who may create or read an order. The field is shown on the order page for any user who can already see that order, which the spec records as an assumption.
- **Secrets in code or logs:** scan performed. No secret, token or environment value is added. The new code does not log the delivery note. Result: nothing to report.
- **Dependency changes:** scan performed. No `package.json`, lock file or import of a new package is in the diff. Result: no new dependency.
- **Unsafe deserialization or command execution:** scan performed. The input is read as text by the existing `readText` reader, which rejects a non-text value (a test covers this). No deserialization or shell call is added. Result: none.
- **Input size and abuse:** scan performed. The app limits the value to 200 characters after trimming, and the database has a `CHECK` of at most 200 characters. The client `maxlength` is only a hint; the server enforces the limit. Result: bounded.
- **Migration safety:** scan performed. The migration is one `ALTER TABLE` that adds a nullable column with a check and no data change. Result: safe to run on existing rows.

## Result

No security issue found. No change was made for security reasons.
