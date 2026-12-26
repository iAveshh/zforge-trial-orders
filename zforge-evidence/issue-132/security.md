# Security review: issue-132

Scan performed: manual read of the diff against origin/main after the merge of the default branch, with the new handler in src/orders/routes.ts.

| Item | Examined | Result |
|---|---|---|
| Injection | The new handler passes only the router's parsed `id` to `assertOrderOf` and `getOrder`, existing functions already used by the order page. | No issue |
| Authentication | The route is not an open route, so the gate requires a live session. | No issue; tested (401) |
| Authorization | `customerAllowed` with `assertOrderOf` before the read. A foreign and an unknown order answer the same body. Admin and staff read any order, as on the order page. The merged changes add no customer route. | No issue; tested |
| Data exposure | A customer gets the JSON of its own order, including `productId`, `weightGrams`, `agreedPrice` and `normalPriceCents` of its lines. The spec names this under Risks. | Accepted by the approved spec; a human reviewer should know |
| Secrets in code or logs | No secrets added. Test passwords are throwaway values. The call logs nothing of its own. | No issue |
| Dependency changes | No package or lock file in the diff. | None |
| Deserialization or command execution | A GET with no body handling of its own; nothing executes commands. | Not applicable |
| Cross-site requests | Read-only GET; no state change. | No issue |
