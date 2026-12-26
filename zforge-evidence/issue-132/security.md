# Security review: issue-132

Scan performed: manual read of the diff against origin/main, with src/accounts/access.ts, src/app.ts (request gate) and `getOrder` in src/orders/store.ts.

| Item | Examined | Result |
|---|---|---|
| Injection | The new handler passes only the router's parsed `id` to `assertOrderOf` and `getOrder`; their queries are parameterised. | No issue |
| Authentication | The route is not in `OPEN_ROUTES`, so the gate requires a live session. | No issue; tested (401) |
| Authorization | `customerAllowed` with `assertOrderOf` before the read. A foreign and an unknown order both throw the same `notFound('Order')`. Admin and staff read any order, as they can on the order page. | No issue; tested |
| Data exposure | A customer now gets the JSON of its own order. The summary fields (note included) are already in the customer's `GET /api/orders`. Line fields such as `productId`, `weightGrams`, `agreedPrice` and `normalPriceCents` come with this call; the spec names this under Risks. | Accepted by the approved spec; a human reviewer should know |
| Secrets in code or logs | No secrets added. The test passwords are throwaway test values. Request logging is unchanged. | No issue |
| Dependency changes | No package or lock file in the diff. | None |
| Deserialization or command execution | A GET with no body handling of its own; nothing executes commands. | Not applicable |
| Cross-site requests | Read-only GET; no state change. | No issue |
