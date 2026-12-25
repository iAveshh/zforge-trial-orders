# Security review: show the order counts per status (issue-95)

Scan performed. The diff against `origin/main` was read by hand.

- Injection: the page line is built from the fixed status list and from numbers computed on the server. It goes through the html template like every other value. No SQL is added. Result: no injection path.
- Authorization: [REDACTED], the same limit the table uses. A customer's counts therefore cover only that customer's orders, and the two-customer test checks this. Result: no new access.
- Authentication: no route, session or sign-in code is changed. Result: not affected.
- Secrets in code or logs: no secret, token or environment value is added to code, logs or evidence. Result: none found.
- Dependency changes: none. The package manifest and the lock file are not in the diff. Result: none.
- Unsafe deserialization or command execution: none added. Result: none found.
- Data exposure: the new line shows counts only, not order contents. The JSON API and CSV export are unchanged. Result: no new exposure.

Conclusion: no security finding.
