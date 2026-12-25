# Security review

Scan performed. The diff against `main` was read by hand (`git diff main...HEAD`), covering the source, migration, docs and tests.

- Injection: every new SQL statement uses bound parameters (`$1`, `$2`, `$3`). `ACTIVE_ADMINS_LOCK` is a fixed string with no input. The HTML page uses the `html` template, so values are escaped. Result: no injection found.
- Access checks: each of the three new routes checks the role first, in the route handler, and the switch service checks the role again under the lock. The gate refuses customers on routes that are not `customerAllowed`, and none of the new routes is listed there. Result: staff and customers are refused; no bypass found.
- Authentication: the sign-in path is unchanged except for the `active` check, which gives the same `wrong_credentials` answer. Open routes in `OPEN_ROUTES` are unchanged. Result: no weakening found.
- Sessions: the lookup filter and the delete end access on the next request. Sessions are still stored as SHA-256 hashes. Result: no issue found.
- Enumeration: a disabled account gives the same answer and log line as a wrong password, and the dummy hash timing path is kept. Result: no new enumeration.
- CSRF: the existing `Origin` check runs before the body is read, for every POST. The session cookie is unchanged (`HttpOnly; SameSite=Lax`). Result: the new forms are covered.
- Secrets in code or logs: the new code logs only the existing "wrong credentials" and "signed in" lines; no email, password or token is logged. The list page never selects `password_hash`. Result: none found.
- Dependencies: no package or lock file was changed in this branch. Result: no new dependency.
- Unsafe deserialization or command execution: none added. Form values are read by the existing `readFields` and `formWhole` helpers. Result: none found.
- Input limits: email and password limits are enforced by the existing `createAccountAs` path, so the form has the same limits as the API. Result: unchanged.

No security findings. No changes were made in this run.
