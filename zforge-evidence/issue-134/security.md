# Security review of issue-134

Scan performed: manual reading of the diff of `src/` and `test/` against `origin/main`, plus `src/accounts/access.ts`. `/security-review` was not used.

| Item | Examined | Result |
| --- | --- | --- |
| Injection (SQL) | the new query in `newestOrderByCustomer` | constant SQL, no input in it; no finding |
| Injection (HTML) | the new cell, built with the `html` template | values are a numeric order id, a date formatted by `toISOString`, and the literal `none`; no user text added; no finding |
| Authorization | `GET /customers` shows order ids and dates of all customers | route and access rules unchanged; the existing test that answers 403 to a customer account on every read route outside the customer list covers it; no finding |
| Authentication | sessions, open routes | unchanged; `/customers` is not an open route; no finding |
| Secrets | diff of code and tests | none added; nothing logged; test e-mail addresses are example.com; no finding |
| Dependencies | changed files list | no package or lock file changed; no finding |
| Deserialization, command execution | diff | none added; no finding |
| Availability | one query over all orders per page view | reachable only with a staff or admin session; cost grows with the number of orders (no index, no paging), as the spec records; accepted risk, not measured |
