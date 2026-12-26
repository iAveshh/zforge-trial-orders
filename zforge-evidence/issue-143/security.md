# Security review of issue-143

Scan performed: manual read of `git diff origin/main...HEAD` (no automated scanner).

- Injection (SQL): the insert and the barcode lookup use bound parameters. No finding.
- Injection (HTML): the new form field is static markup. A taken barcode sent through the form shows the `barcode_taken` message, barcode included, on the error page; only 13 validated ASCII digits can reach that message. No finding.
- Input validation: non-text values are refused; only 13 ASCII digits with a correct check digit pass; the pattern is anchored with no backtracking risk. No finding.
- Authentication and authorization: [REDACTED], so a customer account gets 403 (tested). It is not an open route, so it needs a session. Signed-in staff can already list all products, so the route exposes nothing new. No finding.
- Cross-site requests: read in src/app.ts: every POST is checked for a foreign origin, then the body is read with its checks, then the session and the customer rule are applied, before any route handler runs. No finding.
- Error messages: `barcode_taken` echoes only the validated 13 digits. No finding.
- Secrets in code or logs: none added; the test account password is a test fixture. No finding.
- Dependencies: package.json and the lock file are unchanged. No finding.
- Deserialization and command execution: none added. No finding.
- Migration: adds a nullable column with a unique constraint; existing data is unchanged; `products` is locked briefly while the index is built. No finding.
