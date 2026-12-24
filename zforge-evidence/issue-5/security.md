# Security review

Scan performed: manual review of the diff `origin/main...HEAD` plus the working tree (source and tests). `/security-review` was denied by the run's permission mode ("don't ask" mode) and was not run.

- Injection: the new count query in `src/web/overview.ts` is a constant SQL string with no interpolated values. The marker is rendered through the `html` template helper, which escapes product names. Result: no finding.
- Authorization and authentication: no route, guard or access rule is added or changed. The products page, overview and `GET /api/products` keep their existing access. Result: no finding.
- Secrets in code or logs: no secret, token or environment value is added in code, tests, evidence or logs. Result: no finding.
- Dependency changes: none. `package.json` and lock files are not in the diff. Result: no finding.
- Unsafe deserialization or command execution: no deserialization or command execution is added by this change. Result: no finding.
