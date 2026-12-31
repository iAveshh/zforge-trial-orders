# Security review

Scan performed: yes. The diff against `origin/main` was read by hand.

- Injection: the count query takes the warehouse id as a bound parameter, and the status is a fixed literal. No string is built from input.
- Authorization and authentication: the route is a read-only GET and is not marked `customerAllowed`, so the access gate refuses a customer account with 403 `not_allowed` and a signed-out caller with 401. Staff and admin accounts may read it, the same as `GET /api/warehouses/:id`.
- Secrets in code or logs: none added. The route logs nothing and returns only a number.
- Dependency changes: none. No package file changed.
- Unsafe deserialization or command execution: none. The route does not parse a body or run a command.
- Data exposure: the answer is a count only. It shows no customer, no order content and no warehouse field beyond what `GET /api/warehouses/:id` already shows.

Result: no issue found.
