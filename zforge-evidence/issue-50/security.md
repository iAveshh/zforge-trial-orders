# Security review of issue-50 (high tier)

Scan performed: yes. I read `git diff main...HEAD` myself. `/security-review` was not run.

- Injection: every new query is parameterised (`$1`, `$2`, ...). The `ACTIVE_ADMINS_LOCK` text is a constant. The HTML is built with the `html` template, which escapes values. The only redirect target is the fixed path `/admin/accounts`. Result: no injection found.
- Access rule: the role check comes first in each of the three new routes, and again in the service. Staff and customer sessions get 403 not_allowed. Result: met.
- Authentication: a switched-off account is refused at sign-in with the same `wrong_credentials` answer, and its sessions are filtered out of `findSessionAccount` and deleted at switch-off. The new routes are not in `OPEN_ROUTES`. Result: met.
- CSRF: the existing `isForeign` check in `src/app.ts` refuses a POST whose `Origin` names another host. It does not change in this diff. A request with no `Origin` header is allowed by that check (existing behaviour); the session cookie stays `SameSite=Lax`. Result: no new cross-site surface added.
- Secrets in code or logs: the diff adds no secret, token or environment value. The new log lines are `wrong credentials` and `signed in`, which carry no email, password or token. `listAccounts` never selects the password hash. Result: none found.
- Dependencies: `package.json` and the lock file are not in the diff. Result: no dependency change.
- Unsafe deserialization or command execution: none added. Form values are read with the existing `formWhole` helper and checked by the service. Result: none found.
- Account enumeration: the switched-off and wrong-password answers are identical, and the dummy hash keeps the timing the same. Result: none found.

Conclusion: no security finding in this change.
