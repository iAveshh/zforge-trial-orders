# Security review of issue-158

Scan performed: the diff against main was read by hand (src/invoices/pages.ts and the two test files).

- Injection (XSS): pass. Each address line goes through the html template, which escapes &, <, >, double and single quotes. Only the br elements are markup, and they are constants. A test covers this.
- SQL and command execution: pass. No new query, command or external call.
- Authorization and authentication: pass. The route is unchanged and calls assertInvoiceOf before loading data; test/access-ownership.test.ts expects 404 for another customer's invoice page.
- Personal data: the page now shows the customer's address to those who may open the invoice. The print already shows it to them.
- Secrets in code or logs: pass. None added, and nothing new is logged.
- Dependency changes: none.
- Unsafe deserialization: none.

No security findings.
