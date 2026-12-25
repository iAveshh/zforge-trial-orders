# Review: issue-47 (sign-in and first account)

Reviewed: `git diff origin/main...HEAD` (src/accounts/*, src/app.ts, src/http/router.ts, src/server.ts, db/migrations/014_accounts.sql, docs/api.md, README.md, test/accounts.test.ts), read against zforge-evidence/issue-47/spec.md.

## Spec compliance

Every acceptance criterion has a test or a check (see pr.md, "How verified"). The migration, the scrypt hashes, the SHA-256 token storage, the 30-day expiry, the same 401 for every sign-in failure, the sign-out 204 with the cleared cookie, the 303 redirect for the form, and the startup bootstrap under a transaction-scoped advisory lock all match the spec.

## Correctness

No defects found that need a code change. Points checked:

- SQL is parameterised everywhere (store.ts, service.ts).
- The email match is `lower(email) = lower($1)` on the trimmed input, and the stored email is trimmed and lower-cased, so the match is consistent with the unique index on `lower(email)`.
- `verifyPassword` returns false, never throws, for a malformed stored string; the dummy hash is only computed when no account matches, so unknown emails still pay the scrypt cost.
- `readSessionCookie` matches the cookie name exactly and treats an empty value as no cookie.
- `send()` writes the extra headers for every reply variant, including the 303 and the 204. The `empty` variant is checked before `text` and `json`.
- `ensureFirstAccount` returns before any hashing when both settings are missing, and logs only the setting name, never a value.

## Open items (not fixed; accepted in the spec)

1. Failed sign-ins are not rate-limited or locked out. Accepted by the product owner for this part (spec, Non-goals and Risks).
2. Malformed sign-in input (empty email, over-limit password) is refused before the hash check, so it takes less time than a wrong password. The spec allows this ("without a database lookup"); a malformed input is not a real email, so no account can be discovered through it.
3. Expired `sessions` rows are never removed. Follow-up in the spec.
4. `POST /api/sign-out` without an `Origin` header passes `isForeign`. A cross-site request does not carry the `SameSite=Lax` cookie, so the impact is limited to a logout. Accepted by the spec.
5. Every startup hashes `ADMIN_PASSWORD` before the transaction, even when accounts exist. The spec asks for this order; the cost is one scrypt run per start.
6. `createSession` and `findSessionAccount` take the pool as the first argument, while the spec's signature list omitted it. Behaviour is unchanged; no fix needed.

## Result

No open defect in the change. Nothing was fixed in this run, so no commit was made for review findings.
