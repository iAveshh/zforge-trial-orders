# Security review

Scan performed. The diff against main was read by hand on the present code: `src/orders/routes.ts`, `docs/api.md` and `test/order-warehouse-read.test.ts`.

- Injection: the order id comes from the URL. The router accepts only digits for `:id` (`src/http/router.ts`), and `getOrder` and `getWarehouse` pass it as a bound query parameter (`$1`). Result: no injection path.
- Access check for customers (authorization): the new route is not open to customer accounts. The app's customer check (`src/app.ts`) answers a customer with 403 `not_allowed`. The access tests cover this for an own order and for another customer's order. Result: correct.
- Sign-in check (authentication): unchanged. The route uses the existing session check. Without a session the access-gate tests expect 401 or sign-in. Result: correct.
- Secrets in code or logs: none added. The new code writes no log line and returns no password, hash or token. The handler returns the warehouse row as `getWarehouse` reads it, with its `id`, `name`, `city`, `phone` and `hours`. Result: no secret exposed.
- Data exposure: staff and admin already see these fields in the warehouse list and the single-warehouse call. Customers are refused. Result: nothing new is exposed to anyone who could not already read it.
- Dependencies: none added or changed.
- Unsafe deserialization or command execution: none.

Result: no security issue found.
