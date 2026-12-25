# Security review

Scan performed: yes. Read by hand from the diff of issue-103 (the commits from `ce7dce0` on) against the commit before it. No security scanner was run.

## Items examined

- Injection: the log line is built from four fields only (`method`, `path`, `status`, `ms`). `path` is the request path as received when a route matched (its only parameter, `:id`, is accepted only as a positive whole number up to `MAX_ID`, so it holds digits only), or `(unmatched)`; no typed text reaches the line. `method` is limited to the standard method names, others become `(other)`. Result: no injection path into the log. Pass.
- Authorization and authentication: the change moves the `findRoute` lookup earlier, before the session and origin checks. The lookup is pure and does not change which handler runs, the session check or the 403 and 303 rules. The logging does not affect access. Pass.
- Secrets in code or logs: the session cookie, headers, query strings and bodies are not logged (tests "leaves the cookie, a header and the body out of the line" and "logs an unmatched URL as (unmatched) without its typed text"). No secret or environment value was added to the code or the lock file. Pass.
- Dependency changes: one new runtime dependency, `pino` 10.4.0, pinned exactly in `package.json`. `package-lock.json` records 10.4.0 from `registry.npmjs.org` with an integrity hash (sha512). pino's own package.json declares no `engines` field, so its Node compatibility is not declared by the package; it was exercised by the project's test run (Node per the project's `>=22` engines). Result: accepted, noted in the PR.
- Unsafe deserialization or command execution: none added. The change does not parse input and does not run commands.
- Denial of service: the logger writes one line per request synchronously through pino's default destination (standard output). No new unbounded memory growth; log volume grows with traffic, as the spec records.

## Result

No security finding. One risk is recorded for the human reviewer: a new runtime dependency (pino), pinned and recorded in the lock file.
