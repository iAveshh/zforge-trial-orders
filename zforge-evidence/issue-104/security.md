# Security review: issue-104 (csv-stringify for the orders export)

Scan performed. Scope: the diff against `origin/main` in `src/orders/csv.ts`, `test/orders-csv.test.ts`, `package.json` and the `csv-stringify` entry in `package-lock.json`, plus the unchanged routes that call `ordersCsv`.

- Injection: the values written into the CSV are the same six fields as before. Quoting is done by csv-stringify and matches the old output for every golden vector. Spreadsheet formula injection is not mitigated (a value starting with `=` is written unchanged), exactly as before this change. This is existing behaviour, not a regression, and it is not changed here. Result: no new injection path.
- Authorization and authentication: the route in `src/orders/routes.ts` is unchanged. The ownership tests (`test/access-ownership.test.ts`) pass without change. Result: no change.
- Secrets in code or logs: the diff adds no secret, token or environment value and adds no logging. Result: none found in the diff.
- Dependency changes: one new runtime dependency, `csv-stringify` 6.9.0, pinned exactly (no range). The installed `package.json` reports licence MIT and no runtime dependencies. The lock entry has an `integrity` (sha512) value and resolves from the npm registry. Node 22 support is not declared in the package's `engines` field (none is set); the repository's tests run and pass in this run. Result: acceptable; recorded for the human reviewer.
- Unsafe deserialization or command execution: none added. The change only writes CSV text; the test parser is test-only code.

No issues found that block the change.
