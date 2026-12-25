# Security review of issue-97 (delivery note on orders)

Scan performed: the diff against origin/main was read by hand (`git diff origin/main...HEAD`), with the files it touches: `db/migrations/017_delivery_note.sql`, `src/orders/input.ts`, `src/orders/store.ts`, `src/orders/routes.ts`, `src/orders/pages.ts`, `docs/api.md`, and the tests.

- Injection (SQL): the new value is bound as a parameter (`$3`) in `createOrder`; `getOrder` runs a fixed query with a bound id. No string concatenation of user input. Result: no issue.
- Injection (HTML/XSS): the order page renders `order.deliveryNote` through the `html` template, which escapes it. The test "shows the delivery note on the order page, escaped" checks that `<b>` is stored as `&lt;b&gt;`. The form input has `maxlength="200"`. Result: no issue.
- Input validation: `readText` trims, enforces max 200 and refuses non-text (test "refuses a delivery note that is not text"). Result: no issue.
- Authorization and authentication: the routes `POST /api/orders` and `POST /orders` keep their existing access rules. The diff does not change any route guard. The existing tests "answers 403 not_allowed to every route that changes data" (customer account) and the staff/admin session tests still cover these routes. Result: no change in access.
- Secrets in code or logs: no secrets, tokens or environment values in the diff. No new logging added. Result: no issue.
- Dependency changes: none. `package.json` and the lock file are not in the diff. Result: no change.
- Unsafe deserialization or command execution: none added. Result: no issue.
- Data exposure: the delivery note is returned on the single-order API and shown on the order page (intended by the spec). It is not added to the list API or the CSV export. Result: as specified.
- Migration: additive nullable column with a CHECK on length; no data is rewritten. Result: no issue.

Findings: none that are security defects.
