# Security review of issue-133

Scan performed: read the diff against origin/main (README.md, src/invoices/store.ts, test/payment-failed-log.test.ts) by hand.

- Personal data in logs: found and fixed. Commit 343f81a logged the whole customer record (name, email, address) with the order and invoice for each declined or error payment. It is removed, and the tests now check every log call of those payments. Whether that commit ran anywhere outside tests was not checked.
- Secrets in logs: the line holds no card token. The thrown error's text is left out of it. No finding in the change. The existing handler in src/app.ts still prints unexpected errors to standard error as before.
- Injection, SQL: the one new query is parameterized. No finding.
- Injection, log: the invoice number, ids and amount are made by the application. The status is a fixed provider type or `no_answer`. The reference comes from the provider; today's stand-in generates it. No finding now; check line breaks when a real provider is connected.
- Authorization and authentication: no route, role or session change. The optional `chargeFn` parameter is not reachable from a request. No finding.
- Internal data in logs: invoice number, order and customer ids, amount and provider reference are readable by anyone who reads the log. The owner accepted this.
- Dependencies: no change to package.json or the lock file.
- Unsafe deserialization and command execution: none added.
