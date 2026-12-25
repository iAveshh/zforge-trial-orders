# Security review of issue-96 (discount code on orders)

Scan performed: yes. Read by hand from `git diff main...HEAD` (source, migration 017, docs/api.md, tests). `/security-review` was not called.

Items examined and result:

- Injection: the code is written with a bound parameter (`$3`) in `createOrder` (`src/orders/store.ts`). Output is rendered in `orderPage` (`src/orders/pages.ts`) through the escaping `html` template (`src/web/html.ts`), like every other value on the page. Result: no injection found.
- Authorization and authentication: no route is added. `POST /api/orders` and the form `POST /orders` keep their existing session and role checks; the order page keeps its existing owner check. The code is shown to whoever may already see the order, as the spec states. Result: unchanged, no new exposure.
- Secrets in code or logs: no secret, token or environment value is added. The code is not logged by the new code. Result: none found.
- Dependency changes: `package.json` and the lock file are not in the diff. Result: none.
- Unsafe deserialization or command execution: none added. Input is read by the existing `readText` reader with a 20-character maximum (server-side, so a longer value sent straight to the API is refused). Result: none found.
- Data exposure: the discount code of an order is shown only on that order's page; the list, CSV export and e-mails do not carry it (the list JSON does, as the spec intends). Result: no new exposure beyond the spec.

Result: no security finding.
