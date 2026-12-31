# Security review

Scan performed. The diff against main was read by hand: `src/orders/routes.ts`, `docs/api.md`, and `test/order-warehouse-read.test.ts`, on the present code (commit `b30fafb`).

- Injection: the order id comes from the URL. `getOrder` and `getWarehouse` pass it to the database as a query parameter (`$1`), not in the query text. Result: no injection path.
- Authorization: [REDACTED], so the router refuses a customer with 403 `not_allowed` before the handler runs. Without a session the access-gate tests expect 401 or sign-in. Tests cover both. Result: correct.
- Authentication: unchanged. The route uses the existing session check.
- Secrets in code or logs: none added. The new code writes no log line and returns no password, hash or token. The handler returns only `id`, `name`, `city` and `phone`, picked explicitly from the warehouse row.
- Dependencies: none added or changed.
- Unsafe deserialization or command execution: none.
- Data exposure: the answer shows the warehouse's `id`, `name`, `city` and `phone`. Staff already see these in `GET /api/warehouses`. Customers are refused. Result: nothing new is exposed.

Result: no security issue found.
