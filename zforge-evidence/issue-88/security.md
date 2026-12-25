# Security review of issue-88

Scan performed: the diff against `main` was read by hand (`src/customers/store.ts`, `src/orders/routes.ts`, `src/orders/pages.ts`, `src/orders/sort.ts`, `test/orders-list-city.test.ts`).

- Injection: scan performed. `citiesOf` runs `SELECT id, city FROM customers WHERE id = ANY($1::int[])` with the ids as a bound parameter; no string concatenation of input. The city is rendered through the `html` template, which escapes it (tested with `<` and `&`). Result: no injection.
- Authorization and authentication: scan performed. The route, its session check and `customerOf(account)` filtering are unchanged. `citiesOf` gets only the customer ids of the orders already filtered for the viewer, so a customer cannot see the city of another customer. The access-gate tests pass. Result: no change in authorization.
- Secrets in code or logs: scan performed. No secret, token or environment value is added. No logging is added. Result: none found.
- Dependency changes: scan performed. No change to `package.json`, lockfile or dependencies in the diff. Result: none.
- Unsafe deserialization or command execution: scan performed. No deserialization or process execution is added. Result: none found.
- Data exposure: scan performed. The page shows the city of a customer only to a viewer who can already see that customer's order. Result: no new exposure.

Result: no security finding.
