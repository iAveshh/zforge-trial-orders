# Security review of issue-7 (customer page), verify stage

Scan performed: yes. Manual review of the change (`src/customers/routes.ts`, `src/orders/store.ts`, `test/customer-page.test.ts`; `git diff c2495de HEAD -- src test` is empty, so this is the same code as the earlier review at c2495de), including the cleanup commit b1879c8 and its revert c2495de. The `/security-review` skill was denied in this run by the session's permission mode and was not run; this is a manual review.

- Injection: the new order query uses a bound parameter (`$1`) for the customer id. Values on the page go through the `html` template helper, and the test "escapes the name on the page" covers a name with markup. Result: no injection found.
- Authorization and authentication: the new page is read-only and shows customer and order data without login. This matches the existing pages (`/customers`, `/orders`), which have no login, and the spec states this as an assumption. The AI reviewer raised this as a decision (d-3) and a person accepted it (`ai-review-decisions.json`). Result: no change in access control; a pre-existing design choice, not introduced here.
- Secrets in code or logs: no secrets, tokens or environment values added. The new route adds no logging. Result: none found.
- Dependency changes: none (no package.json or lock file change in the diff). Result: none.
- Unsafe deserialization or command execution: none added. The id is parsed by the router's numeric check before use. Result: none found.
- Input validation: non-numeric, zero, leading-zero and too-large ids return 404 (tests `answers 404, not 500, for the id %s`). Result: pass.

No findings.
