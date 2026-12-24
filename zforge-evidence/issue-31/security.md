# Security review: returns web page (issue-31)

Scan performed: yes. Read by hand from `git diff main...HEAD` (no `/security-review`).

- Injection (SQL): the new store helper `returnRowsOf` uses a parameterised query (`$1` with `[orderId]`). No string concatenation into SQL. Result: no issue.
- Injection (HTML / XSS): all page output goes through the `html` tagged template, which escapes interpolated values. Interpolated values from the store are the return id, the condition, the refund time, the cents amount and the product code and name. Result: no issue.
- Injection (form input): the route reads `line_<id>` and `state` from the form. Quantities are parsed by `formWhole` (non-whole values give `invalid_input`). `state` goes through `readReturn`, which accepts only `unopened` or `damaged`. Result: no issue.
- Access control: the new routes sit at the same level as the other order-page POST forms, with no new permission check. The store checks that the order and the return exist and answers `not_found` otherwise. A return or a refund can be made by anyone who can already use the order page's other forms. Result: no change in access model.
- Authentication: no change to how requests are authenticated. Result: no change.
- Cross-site request forgery: `src/app.ts` refuses a POST with a foreign `Origin` header with `foreign_origin` before the route runs. The new routes are covered by it, and the test `refuses a foreign Origin with 403 and saves nothing` checks this for both routes. Result: no issue.
- Secrets in code or logs: the diff adds no secret, token, or environment value. The errors the page shows are the store's messages, with no stack trace. Result: no issue.
- Dependency changes: none. `package.json` and the lock file are not in the diff. Result: no issue.
- Unsafe deserialization or command execution: none in the diff. Result: no issue.
- Money: the page calls the same `refundReturn` as the API, so the paid amount is the stored `refund_cents`. A repeated press is refused with `already_refunded`, tested. Result: no issue.

Conclusion: no security finding in this change.
