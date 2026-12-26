# Security review: issue-160

Scan performed: manual read of `git diff origin/main...HEAD` for `src/products/routes.ts`, `src/shared/text.ts` and the two test files.

- Injection: the new helper takes a number and returns digits (and a decimal point below 100.00). It goes through the same `html` template as before. No query or command changed. No finding.
- Authorization and authentication: no route, handler or access check changed. No finding.
- Secrets in code or logs: none added; no logging added. No finding.
- Dependencies: this change touches no package file or lockfile. No finding.
- Unsafe deserialization or command execution: none added. No finding.
- Money integrity: the rounding affects display in one column only; stored prices, API values and totals are unchanged. No finding.
