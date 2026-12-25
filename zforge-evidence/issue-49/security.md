# Security review

Scan performed: the diff of the PR branch against `origin/main`, read by hand (`/security-review` was not used). Each item below lists what was examined and the result.

- Injection: the new SQL is `listOrders` with a customer filter (`WHERE o.customer_id = $1`), and the ownership queries in `src/accounts/access.ts` (`assertOrderOf`, `assertInvoiceOf`, `assertReturnOf`). All use bound parameters. The ids reach the queries only through the existing `:id` parsing, which accepts positive whole numbers. Result: no injection found.
- Access control: the session check in `src/app.ts` covers every route, page and API alike. A customer is denied by default and allowed only the ten listed routes. Ownership is checked in the handler before any call to the invoice service. A foreign id answers the same 404 body and page text as an unknown id. Admin and staff accounts are not checked beyond the existing `POST /api/accounts` admin rule. Result: no gap found. The route list was enumerated by the tests, not typed by hand.
- Authentication and sessions: one session lookup per request through `findSessionAccount`; an expired session counts as none. Session creation, sign-out and the cookie are unchanged. Open routes do no lookup. Result: no change in how a session is made or ended.
- Secrets: no secret, token or environment value is in the diff. The test helper uses a test-only account and password, which are not printed. The README gains placeholder values only (`admin@example.com`, `choose-a-long-password`). Logs: no new log line; the sign-in tests check that no password, email or token is logged. Result: no secrets found.
- Dependencies: no change to `package.json` or the lock file in the diff. `vitest.config.ts` changes only the test projects. Result: no dependency change.
- Unsafe deserialization and command execution: none added. The body parser is the existing `readFields`, now also run for a request that carries a body with any method, before the session check. The size limit of 102,400 bytes still applies. Result: no new parsing risk; an unauthenticated caller can make the server read up to that limit before the 303 or 401, which was possible for `POST` before.
- Origin and CSRF: a foreign `Origin` on any `POST` answers 403 `foreign_origin` before the session check, for every caller. Sign-out stays open, and it answers 204 with or without a session. Result: no gap found.
- Redirects: the only redirect added is `/sign-in` with a fixed target. Result: no open redirect.
- Information disclosure: a customer's error pages have no overview link. The customer view omits the product list, the e-mail section and the action forms, and the navigation shows only "Orders". One remaining point is the anonymous navigation noted in the review (a nit): it shows page names only, and the gate refuses each of those pages. Result: no data exposed.

Result: no finding of high or medium severity.
