# Security review: issue-50 (admin accounts page)

Scan performed. Read by hand from `git diff main...HEAD` (source, migration, docs and tests). `/security-review` was not run.

- Injection: scan performed. All new SQL uses bound parameters (`$1`, `$2`, `$3`); the only interpolated text is a constant (`ACTIVE_ADMINS_LOCK`). The new migration is a single additive `ALTER TABLE ... ADD COLUMN`. Result: no injection found.
- Access control for admin-only routes: scan performed. The admin page and the two new form posts each check that the viewer is an admin first and answer 403 not_allowed otherwise. The switch service checks the caller again, and re-checks the caller as an active admin under the lock. The routes are not in the customer allow list. Result: staff and customers are refused before any field is read; tests cover this.
- Authentication and sessions: scan performed. A switched-off account is refused at sign-in with the same `wrong_credentials` answer and log line as a wrong password. The session lookup requires `accounts.active`. A switch-off deletes that account's sessions in the same transaction. Result: no weakening found; the sign-in gate rules in `OPEN_ROUTES` are unchanged.
- Cross-site requests: scan performed. The `Origin` check in `src/app.ts` runs for every POST before routing, so both new form posts are covered. The session cookie setting is unchanged. Result: covered.
- Secrets in code or logs: scan performed. No secret, token or password is logged or returned. The new logs are the existing `wrong credentials` and `signed in` lines. The page never selects `password_hash`, and tests check that the list and the add answers carry no hash. Result: none found.
- Output escaping: scan performed. The admin page is built with the `html` template, so values are escaped; a test covers an email with `<` and `&`. Result: none found.
- Dependencies: scan performed. No change to `package.json` or the lock file in the diff. Result: no new dependency.
- Unsafe deserialization and command execution: scan performed. The new code parses form fields with `formWhole` and string checks only. No `eval`, no shell, no `JSON.parse` of untrusted content is added. Result: none found.
- Enumeration and timing: scan performed. The sign-in path keeps the dummy-hash check, so an unknown email and a switched-off account take the same path as a wrong password. Result: no new enumeration.
- Lockout and race: scan performed. Two admins switching each other off at once are serialised by the fixed lock order; a test covers this. Result: no deadlock or zero-admin state found in the code read.

Findings: none. No change was made in this run.
