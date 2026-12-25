# Security review of issue-91 (medium tier)

Scan performed: the diff against `main` (`src/orders/paging.ts`, `src/orders/pages.ts`, `src/orders/routes.ts`, the test files and the evidence folder), read by hand. No `/security-review` command was used.

- Injection: the `page` value is matched by the strict pattern `/^[1-9][0-9]*$/` and a safe-integer check before any use. The paging links are built with `URLSearchParams`, so every echoed query parameter is percent-encoded, and the `html` template escapes the attribute value. `status` is accepted only from `STATUSES` (`parseStatusFilter`), and `sort` only from `parseSort`. No SQL is added or changed; the order list is still read by the existing `listOrders` call. Result: no injection path found.
- Authorization and authentication: `customerOf(account)` is still applied before the status filter and the slice, so a customer receives only their own orders on every page. The route's `customerAllowed` flag is unchanged. A test covers a customer's paged list (`shows only the own orders of the customer, paged, with no First page link on page 2`). Result: no authorization change; the scope is applied before paging.
- Secrets in code or logs: no secret, token, cookie or environment value is added in the diff, and no logging is added by this change. Result: none found.
- Dependency changes: none. `package.json` and `package-lock.json` are not changed on this branch. Result: none.
- Unsafe deserialization or command execution: none. The change reads the query string only. Result: none found.
- Denial of service: each request still reads every order and line, as the spec accepts; the change only limits the rendered rows to 50. Result: no new exposure beyond the accepted read cost.

Conclusion: no security finding. Nothing was changed in response to this review.
