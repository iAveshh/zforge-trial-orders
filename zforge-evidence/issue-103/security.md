# Security review of issue-103 (request log)

Scan performed. Reviewed the diff against `main` by reading `git diff main...HEAD`.

- Injection: scan performed. The logged fields are the method (limited to the seven standard names, otherwise `(other)`), the matched route path (`:id` only matches a positive whole number) and the status and duration numbers. No user text reaches the line. Result: no issue.
- Authorization and authentication: scan performed. The only change is that `findRoute` runs earlier; it is a pure lookup and the session, origin and body checks are unchanged. Result: no change in access.
- Secrets in code or logs: scan performed. The line contains no cookie, header, body, query string or session value; `test/request-logging.test.ts` checks that cookie, header and body values are absent. The logger is created with `base: null`, so no pid or hostname is added. Result: no issue.
- Dependency changes: scan performed. `pino` 10.4.0 is added as a runtime dependency, pinned exactly. package-lock.json adds pino and its transitive packages; every added `resolved` URL is on registry.npmjs.org and each carries an integrity hash. The registry could not be reached from this run, so package contents were not checked against the registry. Result: new dependency surface, as the spec accepted; no unexpected package or non-registry source found.
- Unsafe deserialization or command execution: scan performed. None added. Result: no issue.

Result: no security findings.
