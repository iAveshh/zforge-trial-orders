# Security review: issue-48 (account roles)

Scan performed. Read `git diff origin/main...HEAD` for the source, migration and docs changes, by hand.

- Injection: every new query uses bound parameters (`$1` to `$4`). Table and column names are fixed in code. Result: no injection found.
- Access control (admin-only rule): `POST /api/accounts` requires a live session (401 `sign_in_required`) and an admin role (403 `not_allowed`), checked in `createAccountAs` in `src/accounts/service.ts`. `GET /api/me` requires a live session. Other routes are unchanged, as the spec's non-goals state. Result: no bypass found.
- Authentication: sessions are looked up by SHA-256 of the token, unchanged. `findSessionAccount` now also joins the role and customer id from the same row. Result: no change to the authentication mechanism.
- Secrets in code or logs: the new code writes no log lines. The password is hashed with the existing `hashPassword` and the hash is never returned. The response contains only id, email, role and customerId. Result: nothing logged or returned.
- Dependency changes: none. `package.json` and the lock file are not in the diff. Result: no new dependencies.
- Unsafe deserialisation and command execution: JSON bodies are parsed by the existing `src/app.ts` path. No `eval`, no child process, no dynamic code. Result: none found.
- Origin and body checks: `POST /api/accounts` gets the existing `foreign_origin`, `too_large` and `invalid_input` checks from `src/app.ts`, which is unchanged. Result: applied.
- Account enumeration: `POST /api/accounts` returns 409 `email_taken` to an admin only; unauthenticated callers get 401 before any email check. Result: no enumeration by unauthenticated callers.

Residual risk, recorded in the spec and not changed here: any admin can create another admin, and existing routes still need no session, as the README states. The API runs on an internal network for now.
