# Security review of issue-91 (order list in pages of 50)

Scan performed: yes. The diff against main was read by hand (src/orders/paging.ts, src/orders/pages.ts, src/orders/routes.ts, the paging tests). The diff adds no dependency and changes no package.json or lock file.

- Injection: the `page` value is parsed by a strict pattern (`/^[1-9][0-9]*$/`) and a safe-integer check, and it is never put into SQL. The page links re-serialise the request's query parameters with URLSearchParams and write them into `href` through the escaping `html` template, so a value cannot close the attribute. Result: no injection found.
- Access control: the route is unchanged in its access rules (customerAllowed). The customer view of the list is filtered by the customer filter function before the rows are paged, and test/orders-paging.test.ts checks that the page for a customer account holds only that account's own orders. Result: no change in access; no leak found.
- Authentication: sessions, sign-in and sign-out code is not touched. Result: not affected.
- Secrets in code or logs: no secret, token or environment value is added, and no log line is added. Result: none found.
- Dependencies: no dependency change in this diff. Result: not applicable.
- Unsafe deserialization or command execution: none added; the query string is read only through URLSearchParams. Result: none found.
- Denial of service: a large `page` value is a safe integer and the slice of an out-of-range page is empty, so no extra work is done. The database still reads every order on each request, as the spec accepts. Result: unchanged from before.

No finding. No open security item.
