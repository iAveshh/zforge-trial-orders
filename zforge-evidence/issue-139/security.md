# Security review of issue-139

Security scan performed by reading the diff against the base branch, plus the unchanged export route and CSV writer.

- Injection (HTML, SQL): the change adds a fixed class attribute and a fixed CSS rule. No user input reaches them. No query changed. Result: no issue.
- Authorization and authentication: `GET /api/orders.csv` is unchanged; a customer account is limited to its own orders by `customerOf`, tested in `access-ownership.test.ts`. Result: no issue.
- Secrets in code or logs: none added; the new test uses throwaway test credentials only. Result: no issue.
- Dependency changes: none (`package.json` and the lock file are not in the diff). Result: no issue.
- Unsafe deserialization or command execution: none in the diff. Result: no issue.

## Observation on unchanged code (pre-existing, not part of this change)

The CSV writer (`src/orders/csv.ts`) does not neutralise customer names that begin with a formula character such as `=`; the existing tests expect them to pass through unchanged. A spreadsheet program may evaluate such a cell. Customer names are entered through routes that customer accounts are not allowed to use. The spec excludes any change to the file, so this is left for a person to decide.
