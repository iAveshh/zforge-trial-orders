# Security review: read one warehouse by id

Scan performed. The diff against `origin/main` was read by hand.

## Items examined

- Injection: the id is passed as a bound parameter (`WHERE id = $1`) in `getWarehouse`, `src/warehouses/store.ts`. The route only accepts a whole number, so no SQL text is built from input. Result: no issue.
- Access rules (who may call it): the new route sets no customer-access option, so the app's default rule applies. Customer accounts get 403 `not_allowed`, and signed-out requests get 401. The tests "refuses a customer account with 403 not_allowed" and "answers a signed-out request with 401" passed. Result: no issue.
- Authentication: no change to sign-in, sessions or cookies. Result: not applicable.
- Secrets in code or logs: the diff adds no secrets, tokens or environment values. The test file uses placeholder passwords that exist only inside the test. The new route adds no logging of its own; the app's request log records it with its path and status and no query string, as for every other route except the health check. Result: no issue.
- Dependency changes: none. `package.json` and the lock file are unchanged. Result: no issue.
- Unsafe deserialization or command execution: none. The response is the row returned by the database, serialized as JSON. Result: no issue.
- Information exposure: the response holds only `id`, `name` and `city`, which the warehouse list already shows to admin and staff accounts. Result: no issue.

## Result

No security issue found in this change.
