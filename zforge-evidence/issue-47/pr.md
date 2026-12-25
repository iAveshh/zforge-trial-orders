# Sign-in: accounts and sign-in

## Why

Anyone who can reach the application can open and change everything, and nothing ties a request to a person. This change adds accounts and a way to sign in and out, so that later parts can require a sign-in. No page or API route requires one yet.

## What changed

- Migration `014_accounts.sql` adds the `accounts` table (email unique ignoring case, scrypt password hash) and the `sessions` table (token hash, account, expiry).
- Passwords are stored only as salted scrypt hashes. Session tokens are 32 random bytes in the `session` cookie; only their SHA-256 is stored. A session lasts 30 days.
- `POST /api/sign-in` answers 200 and sets the cookie for a correct pair. Every wrong or malformed pair answers 401 `wrong_credentials` with the same body and message.
- `GET /sign-in` shows the sign-in form; its form posts to `POST /sign-in`, which redirects to `/` with the cookie on success and shows the error page on failure.
- `POST /api/sign-out` deletes the session named by the cookie, if any, clears the cookie and answers 204 in every case.
- At startup, after the migrations, the first account is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD` when no account exists and both are set. It is created in one transaction under an advisory lock, so two processes that start together create only one account. A missing or over-limit setting creates nothing and is named in the log without its value.
- The README and `docs/api.md` describe the two settings, the two API calls and the sign-in page.

## How verified

Automated: `bash scripts/test.sh` (type check and the whole test suite, including the new `test/accounts.test.ts`) and `npm run build` both exit 0. The recorded output is in the evidence folder.

Reviewed by hand against the spec: the diff, the SQL (parameterised), the password and token handling, and the cookie and sign-out answers. Reviewer subagent checkpoint: APPROVE (see the pre-done checkpoint). Security review: `security.md`.

Acceptance criteria:

- AC1: test/accounts.test.ts "sign-in routes" > "signs in through the API: 200, the body is exactly { ok: true }, and the token is only in the cookie" - passed
- AC2: test/accounts.test.ts "sign-in routes" > "answers the same 401 wrong_credentials for every malformed or wrong input"; "sign-in service" > "gives the same 401 for every malformed or wrong input, without a database lookup" - passed
- AC3: test/accounts.test.ts "sign-in service" > "matches the email ignoring letter case and surrounding spaces"; "account and session store" > "stores the trimmed, lower-cased email" - passed
- AC4: test/accounts.test.ts "sign-in routes" > "shows the sign-in page with the form" - passed
- AC5: test/accounts.test.ts "sign-in routes" > "signs in from the form: 303 to /, with the cookie; a wrong pair is a 401 page with no cookie" - passed
- AC6: test/accounts.test.ts "sign-in routes" > "signs out: 204 deletes the session and clears the cookie; with no or an unknown cookie it is still 204" - passed
- AC7: test/accounts.test.ts "account and session store" > "gives nothing for a session that has expired" - passed
- AC8: test/accounts.test.ts "first account bootstrap" > "creates one account from both settings, and a second call creates nothing more"; "creates exactly one account when two starts run at the same time" - passed
- AC9: test/accounts.test.ts "first account bootstrap" > "changes nothing when an account already exists" - passed
- AC10: test/accounts.test.ts "first account bootstrap" > "does nothing and logs nothing when both settings are missing or blank"; "logs the missing setting and creates nothing when exactly one is set"; "refuses over-limit or zero-byte settings, logs the setting but never its value" - passed
- AC11: test/accounts.test.ts "password hashing" > "stores the scrypt parameters, the 16-byte salt and the 64-byte key"; "sign-in service" > "logs no email, password or token"; "sign-in routes" > "signs in through the API: 200, the body is exactly { ok: true }, and the token is only in the cookie" - passed
- AC12: test/accounts.test.ts "account and session store" > "creates a session whose token is 43 base64url characters and stores only its SHA-256 hash" - passed
- AC13: test/accounts.test.ts "sign-in routes" > "leaves the existing pages answering 200 with no cookie"; the existing route test files pass in the full suite - passed
- AC14: test/accounts.test.ts "startup and documentation" > "documents the settings and the sign-in calls, and drops the no-sign-in sentence"; "lists the two calls in each Errors row that applies to every POST" - passed
- AC15: `bash scripts/test.sh`, the type check and `npm run build` - passed (exit 0)

Not verified: no manual check in a browser; the sandbox deploy has not run yet (it runs in the deploy stage); no load test of the sign-in path. Failed sign-ins are not rate-limited, which is a known follow-up and not part of this change.

## Risk and rollback

Risk: failed sign-ins are not rate-limited, so password guessing is only slowed by scrypt and the identical failure answers. The cookie has no `Secure` attribute because the application runs on plain HTTP inside the network; `HttpOnly` and `SameSite=Lax` are set. Expired session rows are kept until a cleanup is added.

Rollback: revert the code. Keep `014_accounts.sql` in place, because the migrator refuses to start when an applied migration is missing from the folder; the unused tables do not change existing data. To remove the tables later, add a forward migration with the next free number that drops `sessions` and `accounts`, after the code is reverted.

## Out of scope

- Requiring a sign-in for any page or API route (later parts).
- Roles, sign-up, password change or reset, account listing and deletion.
- Rate limiting or lock-out after failed sign-ins, and navigation links to sign in or out.
- Single sign-on, email verification, and any third-party identity provider.
