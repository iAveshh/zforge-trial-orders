# Security review: issue-104 (csv-stringify for the orders export)

Scan performed. Scope: `git diff main...HEAD` in `src/orders/csv.ts`, `test/orders-csv.test.ts`, `package.json` and the `csv-stringify` entry in `package-lock.json`, plus the unchanged routes that call `ordersCsv`.

- Injection: the six values written to the CSV are the same as before. Quoting is done by csv-stringify and matches the old output for every golden vector. Spreadsheet formula injection is not mitigated (a value starting with `=` is written unchanged), exactly as before this change. This is existing behaviour, not a regression. Result: no new injection path.
- Authorization and authentication: the route in `src/orders/routes.ts` is unchanged. `test/access-ownership.test.ts` is unchanged and passes. Result: no change.
- Secrets in code or logs: the diff adds no secret, token, environment value or logging. Result: none found.
- Dependency changes: one new runtime dependency, `csv-stringify` 6.9.0, pinned exactly with no range. The lock entry carries an `integrity` value. Licence MIT, per the package metadata recorded in the lock and `pr.md`. Node 22 support is not declared in the package's own `engines` field; the repository's tests run and pass on the runner. Result: acceptable; recorded for the human reviewer.
- Unsafe deserialization or command execution: none added. The change only writes CSV text; the test parser is test-only code. Result: none.

No issues found that block the change.
