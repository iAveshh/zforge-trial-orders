# Security review of issue-103 (request log)

Scan performed. Reviewed `git diff main` by reading the changed files: src/app.ts, src/http/request-log.ts, package.json, package-lock.json, test/helpers/app.ts and the tests.

- Injection: the log line is built as a JSON object by pino from four fields (`method`, `path`, `status`, `ms`). No user text is interpolated into a string, and `method` is limited to the seven standard names; any other value is logged as `(other)`. A matched `path` holds no free text, because `:id` only matches a positive whole number. Result: no injection path found.
- Authorization and authentication: `findRoute` is moved before the origin, body and session checks. It is a pure lookup and only decides the logged path. The checks themselves, their order and their responses are unchanged. Result: no change to access control.
- Secrets in code or logs: the log line holds no cookie, header, body, query string or session value. The test "leaves the cookie, a header and the body out of the line" passed. The `pid` and `hostname` fields are removed with `base: null`. No secret or environment value is in the diff. Result: no secret is logged or committed.
- Dependency changes: `pino` 10.4.0 is added as a runtime dependency with an exact pin, with eleven transitive packages in the lock file. The package is an established logger. The integrity values were not checked against the registry, which was unreachable in this run; `npm ci` in CI is the first check. Result: a new dependency to be checked at install; no other issue found.
- Unsafe deserialization or command execution: none added. No `eval`, no child process, no parsing of untrusted data beyond the existing readers. Result: none found.
- Log volume and denial of service: each request writes one line to standard output. This is the requested behaviour. Result: noted, no change needed.
