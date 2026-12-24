# Security review: issue-35

Scan performed: yes. Read by hand from `git diff origin/main...HEAD` (no `/security-review`). Scope: `src/orders/store.ts`, `docs/api.md`, `README.md`, and the tests.

| Item | Result |
| --- | --- |
| Injection | The new SQL in `addLine` passes `orderId`, `productId` and `quantity` as bound parameters (`$1`, `$2`, `$3`). No string concatenation is added. Passed. |
| Authorization and authentication | No route, middleware or auth check is changed. `POST /api/orders/:id/lines` keeps its existing checks. The customer's list is read from the order's own customer, not from request input. Passed. |
| Secrets in code or logs | No secrets, tokens or environment values are added to code, docs, tests or logs. Passed. |
| Dependency changes | No `package.json` or lockfile change in the diff. Passed. |
| Unsafe deserialization or command execution | No deserialization, `eval`, shell or process execution is added. Passed. |
| Data exposure | The price comes from the customer's own list, which is already readable through the existing customer and price-list calls. No new field is returned beyond `unitPriceCents`, which existed before. Passed. |
| Concurrency and integrity | The price is read in the same statement that inserts the line, after the order row is locked (`SELECT ... FOR UPDATE`), so a line cannot get a price from a half-written list change. Covered by the open-change test. Passed. |

Result: no security findings. The change adds no new attack surface.
