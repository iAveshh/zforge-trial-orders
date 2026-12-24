# Security review

scan performed: manual review of the change against `main`. The `/security-review` skill was denied in this run (permission mode "don't ask"), so that automated scan was not run; this manual review is the security review for this change.

Scope examined: `src/orders/input.ts` (one line), `test/orders.test.ts` (including commit `349c273`), and the changed evidence files.

- Injection: the change adds a lower bound to an integer read. No new string is built into SQL, shell, HTML or a path. Result: no issue.
- Authorization and authentication: no route, guard or session code is changed. The API and form still go through the same routes. Result: no change in access.
- Secrets in code or logs: the diff contains no keys, tokens or environment values. The test uses the name "Quantity probe" and plain numbers. Result: none found.
- Dependency changes: `package.json`, `package-lock.json`, `scripts/` and `.github/` are unchanged against `main`. Result: none.
- Unsafe deserialization or command execution: none added. Form and JSON values are still checked by `readWhole` (integer, max, now min) before use. Result: none.
- Input validation: a quantity of 0 or less is now refused, so a negative quantity can no longer lower an order total. The upper bound and the other refusals are unchanged. Result: the change tightens validation.

Findings: none. Nothing open.
