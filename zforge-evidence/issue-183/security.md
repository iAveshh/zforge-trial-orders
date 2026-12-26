# Security review of issue-183

scan performed: manual reading of the diff against origin/main (src, test, README).

- SQL injection: the new query in src/orders/store.ts passes the customer id and order id as parameters ($1, $2); no string building from input. No finding.
- Cross-site scripting: the warning is rendered through the html template (src/web/html.ts, checked: every interpolated value is escaped unless it is itself Html); its values are the product code and two numbers. No finding.
- Authorization and authentication: GET /orders/:id still calls assertOrderOf before anything is read; the history query uses the customer id of the loaded order, not request input. A customer account sees a number derived only from its own orders. No route or permission changed. No finding.
- Secrets in code or logs: no secrets and no new logging. The test password in test/order-page-unusual.test.ts is a throwaway value for a test database. No finding.
- Dependency changes: none; no package or lock file changed. No finding.
- Deserialization and command execution: none added. No finding.
- Denial of service: one extra aggregate query over one customer's order lines, for drafts only. Accepted, noted in the spec.
