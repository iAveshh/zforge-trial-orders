# Security review: issue-47 (sign-in and first account)

Scan performed: read of `git diff origin/main...HEAD` for the change, by hand, against the checklist below.

- Injection: scan performed. All database access is parameterised (`$1`, `$2`, `$3` in src/accounts/store.ts and src/accounts/service.ts); the migration is static SQL. No string is concatenated into SQL. The sign-in page (src/accounts/pages.ts) has no user input in it, and the error page uses the fixed `wrong_credentials` message. Result: no issue.
- Authentication: scan performed. Passwords are hashed with scrypt (N=2^14, r=8, p=5, 16-byte random salt, 64-byte key) and compared with `timingSafeEqual`. Session tokens are 32 random bytes, stored only as SHA-256. Each sign-in issues a new token. Expired sessions are refused (`expires_at > now()`). Result: no issue. Known gap, accepted in the spec: no rate limit or lock-out on failed sign-ins.
- Access control: scan performed. No route newly requires a session in this part (spec, Non-goals). Sign-out only deletes the session named by the request's own cookie. Result: no issue within scope.
- Secrets in code or logs: scan performed. `ADMIN_PASSWORD` and `ADMIN_EMAIL` are read from the environment and never logged; startup log lines name the setting, never its value. Sign-in logs only `signed in`, `wrong credentials`, `first account created` and `accounts exist`. Tests cover "logs no email, password or token" and "logs no password or email when the account is created". No secret or token is committed. Result: no issue.
- Cookies: scan performed. `session` is `HttpOnly; SameSite=Lax; Path=/`, with `Max-Age` 30 days, and `Max-Age=0` on sign-out. `Secure` is not set, as the spec records (plain-HTTP internal deploy, confirmed by the product owner). Result: accepted per spec.
- Dependency changes: scan performed. The diff has no change to `package.json` or the lock file; no new npm dependency. Result: no issue.
- Unsafe deserialization and command execution: scan performed. Request bodies go through the existing `readFields` JSON/form parser. No `eval`, no `Function`, no child process, no `JSON.parse` of untrusted data outside that parser. Result: no issue.
- Input limits: scan performed. Email is capped at 254 code points and password at 1024; a zero byte in the email is refused; both are checked before any database lookup. Result: no issue.
- Cross-site requests: scan performed. `isForeign` refuses a POST whose `Origin` names another site; `SameSite=Lax` stops the cookie on cross-site POSTs. A request without `Origin` passes `isForeign` (existing behaviour, spec-accepted). Result: accepted per spec.
- Error detail: scan performed. Every sign-in failure is the same 401 `wrong_credentials` with the same message. The `/sign-in` error page and the API answer carry no details. Result: no issue.

Open items, accepted in the spec: no failed-sign-in limit; no `Secure` attribute on the cookie; expired session rows are not removed.

Result: no vulnerability found in the change.
