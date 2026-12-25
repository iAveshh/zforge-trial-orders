# Security review of issue-103 (request log)

Scan performed. Reviewed the diff against `main` by reading it.

- Injection: scan performed. The logged fields are the method (limited to the seven standard names, otherwise `(other)`), the matched route path (`:id` only matches `^[1-9]\d{0,9}$`) and the status and duration numbers. No user text reaches the line. Result: no issue.
- Authorization and authentication: scan performed. The only change is that `findRoute` runs earlier; it is a pure lookup and the session, origin and body checks are unchanged. Result: no change in access.
- Secrets in code or logs: scan performed. The line contains no cookie, header, body, query string or session value; `test/request-logging.test.ts` checks that cookie, header and body values are absent. The logger is created with no secret fields. Result: no issue.
- Dependency changes: scan performed. `pino` 10.4.0 is added as a runtime dependency, pinned exactly. package-lock.json adds pino and its transitive packages (`@pinojs/redact` 0.4.0, `atomic-sleep` 1.0.0, `on-exit-leak-free` 2.1.2, `pino-abstract-transport` 3.0.0, `pino-std-serializers` 7.1.0, `process-warning` 5.1.1, `quick-format-unescaped` 4.0.4, `real-require` 1.0.0, `safe-stable-stringify` 2.5.0, `sonic-boom` 4.2.1, `thread-stream` 4.2.1), each with a resolved URL on registry.npmjs.org and an integrity hash. The registry could not be reached from this run, so the package contents were not checked against the registry; the installed copy in node_modules was read for its metadata only. Result: new dependency surface, as the spec accepted; no unexpected package found.
- Unsafe deserialization or command execution: scan performed. None added. Result: no issue.

Result: no security findings.
