# Security review

Scan performed. The diff against `main` (`git diff main...HEAD`) was read by hand, covering `src/`, `db/migrations/016_account_active.sql`, `docs/api.md`, `README.md` and the tests. `src/app.ts`, `src/http/` and the route tables were read to confirm the gate.

- Injection: every new SQL statement uses bound parameters (`$1`, `$2`, `$3`). The one fixed string, `ACTIVE_ADMINS_LOCK`, takes no input. The new HTML page is built with the `html` template, which escapes values (a test covers an email with `<` and `&`). Result: no injection found.
- Access checks: each of the three new routes tests that the caller is an admin before it reads any form field. The service functions `setAccountActive` and `createAccountAs` test it again, and the switch re-tests the caller under the lock. None of the new routes is in `customerAllowed`, so the gate in `src/app.ts` refuses customers too. Result: staff and customers are refused on every route; no bypass found.
- Authentication: sign-in still verifies the password (or the dummy hash) before the `active` check, and an off account gets the same `wrong_credentials` answer and log line as a wrong password. `OPEN_ROUTES` in `src/accounts/access.ts` is unchanged. Result: no weakening found.
- Sessions: the lookup filters `accounts.active`, and a switch-off deletes the account's sessions in the same transaction. Session tokens are still stored as SHA-256 hashes, and the cookie is unchanged (`HttpOnly; SameSite=Lax`). Result: no issue found.
- Account enumeration: an unknown, wrong or switched-off account gives the same answer, the same log line and the same timing path. Result: no new enumeration.
- CSRF and origin: `src/app.ts` checks `isForeign(request)` for every POST before the body is read and before the session check (lines 172-174), which covers the two new form posts. Result: covered.
- Secrets in code or logs: the new code logs only the existing `wrong credentials` and `signed in` lines. No email, password, hash or token is logged. The list query never selects `password_hash`, and `AccountRow` has no hash field. Result: none found.
- Dependencies: no package, lock file or script was changed on this branch. Result: no new dependency.
- Unsafe deserialization or command execution: none added. Form values pass through the existing `readFields` and `formWhole` helpers. Result: none found.
- Input limits: the email and password limits come from `createAccountAs`, so the form has the same limits as the API. The switch field accepts only `on` or `off`. Result: unchanged or stricter.
- Lock and race safety: the fixed lock order and the `FOR SHARE` guards close the paths where a switch-off could race with sign-in, session creation or an add by the same admin. Result: no issue found.

No security findings. No changes were made in this run.
