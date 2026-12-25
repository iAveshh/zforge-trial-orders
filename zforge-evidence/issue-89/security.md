# Security review: issue-89 (filter the order list by status)

Scan performed. The diff against the base branch was read by hand: `src/orders/filter.ts`, `src/orders/pages.ts`, `src/orders/routes.ts`, and the three new test files. `package.json` and the lock file are not in the diff.

- Injection (HTML): the status values in the links come only from the `STATUSES` constant. The active status is checked against `STATUSES` before it is used. The sort key comes from `parseSort`. The `status` value in the sort links is a known constant, so it cannot inject markup. Result: no finding.
- Injection (SQL): the filter is applied in JavaScript to rows already loaded by `listOrders`. No SQL is added or changed. Result: no finding.
- Access control: in the list route, a customer's orders are limited to that customer's own before the status filter runs, so the filter only narrows what a customer already sees and cannot widen it. The customer test in `test/orders-status-filter.test.ts` checks this. Result: no finding.
- Authentication: no change to sign-in, sessions or the access gate. Result: no finding.
- Secrets: no token, key or environment value is added. The only credential-like string is the test password `customer-secret` in `test/orders-status-page.test.ts`, a fixture for a test account. Result: no finding.
- Logging: no new log line is added. Result: no finding.
- Dependencies: no dependency is added or changed. Result: no finding.
- Unsafe deserialization or command execution: none added. Result: no finding.
- Input handling: a repeated or unknown `status` is treated as no filter. The API and CSV are not changed. Result: no finding.

Conclusion: no security finding for this change.
