# Security review of issue-98 (order source)

Scan performed: yes. I read the diff of the PR branch against `origin/main` by hand (the change is in `src/orders/input.ts`, `src/orders/store.ts`, `src/orders/pages.ts`, `src/orders/routes.ts`, `db/migrations/020_order_source.sql`, `docs/api.md`, and the tests).

- **Injection:** the source is checked against the allowlist `phone`, `email`, `web` in `readSource` before any query runs (`src/orders/input.ts`). The insert passes it as a bound parameter (`$5` in `createOrder`, `src/orders/store.ts`), not by string concatenation. The database also has a CHECK constraint. The order page prints the source through the escaping HTML template, and the value is one of three fixed words. Result: no injection path found.
- **Authorization and authentication:** no new route was added. The new-order form and POST /api/orders keep the existing sign-in and staff/admin rules. `GET /orders/:id` keeps its existing rule: a customer sees only their own order. The source line is shown to that customer as the spec decided; the source is not private. `test/order-page-source.test.ts` checks that a customer of another order is still refused. Result: unchanged rules, no weakening found.
- **Secrets in code or logs:** the diff adds no credentials, tokens, environment values or log lines. The refusal path returns a message that names the allowed values, not the input. Result: none found.
- **Dependency changes:** no `package.json` or lock-file change is in the diff. Result: none.
- **Unsafe deserialization or command execution:** none added. The input is read as form or JSON fields through the existing `readNewOrder` path. Result: none found.
- **Input size and types:** a non-string value (number, boolean, object) is refused with 400 `invalid_input` (`test/orders.test.ts`, "refuses %s as a source"). Result: handled.

Findings: none that block this change. The open items in `review.md` (migration number, other ticket's work in the diff, ticket change after the snapshot) are not security findings.
