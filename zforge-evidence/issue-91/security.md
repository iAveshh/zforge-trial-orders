# Security review of issue-91 (order list in pages of 50)

Scan performed: the diff against origin/main was read by hand (src/orders/pages.ts, src/orders/paging.ts, src/orders/routes.ts; tests only in test/).

- Injection: the `page` query value is matched by the regex `^[1-9][0-9]*$` and a safe-integer check before use; any other value becomes null. The page links are built with URLSearchParams and rendered through the html template, which escapes interpolated values. Result: no injection found.
- Authorization and authentication: the route keeps its existing access rules (customerAllowed: true) and the existing customerOf(account) filter, which runs before sorting and paging. No new route, no change to sign-in or sessions. Result: a customer sees only their own orders; covered by the customer test in test/orders-paging.test.ts.
- Secrets in code or logs: no secret, token or environment value is added or logged. Result: none found.
- Dependency changes: none. package.json and the lock file are not in the diff. Result: none.
- Unsafe deserialization or command execution: none added; the change parses a query string only. Result: none found.
- Data exposure: the JSON API and the CSV export return all orders as before (unchanged routes); the list page now sends at most 50 rows per request. Result: no new exposure.

No issues found.
