# Security review: returns tables and rules

Scan performed. Reviewed the diff against `origin/main` by reading it: the migration, `src/returns/rules.ts`, `src/returns/refund.ts` and the two new test files.

- Injection: scan performed. The migration is fixed DDL with no interpolated values. The rules and the refund are pure functions with no SQL, shell or HTML. Result: no injection surface added.
- Authorization and authentication: scan performed. The change adds no route, handler or session code. The rules are called later by the API part, which must enforce the caller's rights. Result: nothing to check in this change; noted for the API part.
- Secrets in code or logs: scan performed. No secrets, tokens, connection strings or environment values in the diff. The tests use a fixed local database through the existing helpers. Result: none found. The error messages name order line ids and contain no customer data.
- Dependency changes: scan performed. `package.json` and the lock file are not in the diff. Result: no new dependencies.
- Unsafe deserialization or command execution: scan performed. No `eval`, no child processes, no parsing of untrusted input. Result: none.
- Data integrity: scan performed. The migration adds `CHECK` constraints for `state` and `quantity` and foreign keys to `orders` and `order_lines`. It touches no existing table. Result: no change to existing data.

Result: no security finding in this change.
