# Security review of issue-99 (free shipping over 100)

Scan performed. Reviewed by reading `git diff origin/main...HEAD` (source, migration 017, docs, tests). Result per item:

- Injection: scan performed. The one new query, `invoiceShippingByOrder` in `src/orders/store.ts`, is parameterised (`order_id = ANY($1::int[])`) and takes ids from the already-authorised order list. The migration is static SQL. The invoice service request is built with `JSON.stringify`, and `invoice-service/server.py` validates `shipping_cents` with `whole(...)`. Result: no issue.
- Authorization and authentication: scan performed. `GET /orders/:id` still calls `assertOrderOf(pool, account, id)` before the new shipping lookup. The orders list and CSV still start from `listOrders(customerOf(account))` and `listOrderExport(pool, customerId)`, so the new shipping lookup only adds a value to rows the caller can already see. No route, role or gate changed. Result: no issue.
- Secrets in code or logs: scan performed. No credentials, tokens or environment values in the diff. No new log lines. Result: no issue.
- Dependency changes: scan performed. No `package.json`, lockfile or Python requirements change in the diff. Result: no change.
- Unsafe deserialization or command execution: scan performed. No `eval`, no child process, no new deserialisation. The `pricing-cases.json` change is test data read with `JSON.parse` as before. Result: no issue.
- Money integrity (not a listed category, checked because it affects what a customer pays): scan performed. Shipping is an integer from the rule or from the stored invoice (default 750 for old rows), used in integer arithmetic. The payment charges the invoice total as before. Result: no issue.

No security findings. Nothing was changed for this review.
