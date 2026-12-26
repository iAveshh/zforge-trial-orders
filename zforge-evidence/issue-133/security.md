# Security review of issue-133

Scan performed: read the diff against origin/main (README.md, src/invoices/store.ts, test/payment-failed-log.test.ts) by hand.

- Injection, SQL: the one new query is parameterized. No finding.
- Injection, log: the invoice number, ids and amount are made by the application. The status is a fixed provider type or `no_answer`. The reference comes from the provider; today's stand-in generates it from a random UUID. No finding now; check line breaks when a real provider is connected.
- Authorization and authentication: no route, role or session change. The new optional `chargeFn` parameter is not reachable from a request. No finding.
- Secrets and personal data in logs: the line holds no card token, name, email or address. The thrown error's text is left out of the line. No finding in the change. The existing handler in src/app.ts still prints unexpected errors to standard error as before; this change does not alter it.
- Internal data in logs: invoice number, order and customer ids, amount and provider reference are now readable by anyone who reads the log. This is what the ticket asks for.
- Dependencies: no change to package.json or the lock file.
- Unsafe deserialization and command execution: none added.
