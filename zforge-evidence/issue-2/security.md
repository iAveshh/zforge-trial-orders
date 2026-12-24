# Security review of issue-2

Scan performed: yes, manual review of the final code in the range `f0ed050..HEAD` (`src/orders/pages.ts`, `src/orders/routes.ts`, `test/orders.test.ts`, `test/invoice-service-down.test.ts`). The `/security-review` skill was denied by the run's permission mode, so this review is manual, not the skill.

- Injection: scan performed. The new amounts are numbers from `orderTotals`, formatted by `formatCents` and inserted through the `html` template, the same escaping path the other fields use. No string concatenation, no SQL and no new query. Result: no issue.
- Authorization and authentication: scan performed. `GET /orders/:id` keeps its existing handler and access path; the change only adds a computation on the order already loaded by `getOrder`. No new route and no change to who may read an order. Result: no change in access.
- Secrets in code or logs: scan performed. The diff adds no secrets, tokens, environment values or log lines. Result: none found.
- Dependency changes: scan performed. `package.json` and the lock files are not in the change list. Result: no dependency change.
- Unsafe deserialization or command execution: scan performed. The change reads no new input, parses nothing new and runs no command. Result: none found.
- Outbound calls: scan performed. The page does not call the invoice service (the spec requires this; the new test covers it with the service down). Result: no new network call.

Conclusion: no security finding for this change.
