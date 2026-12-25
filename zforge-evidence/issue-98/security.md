# Security review of issue-98 (save where an order came from)

Scan performed: yes. Read by hand from `git diff origin/main...HEAD`; no security scanner was run.

- Injection: the source reaches SQL only as a bound parameter (`$3` in `createOrder`). The value is first checked against the fixed list `phone`, `email`, `web`, and the database column has a `CHECK` constraint. Result: no injection path.
- Authorization and authentication: the order page is still served by the existing access rules. The source is shown to staff and to the customer who owns the order; another customer still gets the same 404 as an unknown order (`test/order-page-source.test.ts`). The POST route still requires the existing session rules. Result: no change in who can read or create orders.
- Secrets in code or logs: the diff adds no secrets, tokens or environment values, and adds no logging. Result: none found.
- Dependencies: `package.json` and the lock file are not in the diff. Result: no dependency change.
- Unsafe deserialization or command execution: none added. The form and JSON fields are read by the existing `Fields` reader and validated by `readSource`. Result: none found.
- Output encoding: the order page writes `order.source` into the existing HTML template. The value is one of three fixed strings from the database. Result: no XSS path added.

Conclusion: no security issue found in this change.
