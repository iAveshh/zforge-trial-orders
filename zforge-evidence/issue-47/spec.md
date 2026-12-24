# Sign-in: accounts (issue-47, #47)

## Problem

Anyone who can reach the application can open and change everything. There are no accounts, so nobody can be identified, and no page or API call can be tied to a person. The ticket asks for accounts and a way to sign in and out. This part creates the accounts and the sign-in; it does not yet require a sign-in for any page or API call (the ticket puts that in later parts).

## Goals

- `POST /api/sign-in` with the JSON body `{ "email", "password" }` answers 200 for a correct pair and sets the cookie `session`. A wrong email or a wrong password answers 401 with the error code `wrong_credentials`, the same status, code and message for both.
- `GET /sign-in` shows one page with an email field, a password field and a submit button. Its form posts form-encoded to `POST /sign-in`, which uses the same check as the API; on success it sets the cookie and redirects with 303 to `/`, and on failure it shows the error page with `wrong_credentials`.
- `POST /api/sign-out` ends the session named by the `session` cookie (its row is deleted) and clears the cookie. It answers 204 whether or not a session was present.
- At startup, after the migrations run: when no account exists and both `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set, the application creates the first account from them. When an account already exists, nothing is created or changed. When either setting is missing, no account is created and the application starts as it does today.
- Passwords are stored only as salted scrypt hashes. The session token is stored only as its SHA-256 hash.

## Non-goals

- Requiring a sign-in for any page or API route (the ticket's out-of-scope item; later parts do that). The existing routes keep their behaviour and answers.
- Roles, permissions, or more than one kind of account. Every account is equal in this part.
- Sign-up, password change, password reset, account listing or account deletion.
- Lock-out or rate limiting after failed sign-ins (noted under Risks and rollback as a follow-up; not in this part).
- Single sign-on, email verification, or any third-party identity provider.
- Changing the stand-in payment provider, the invoice service or the customer, order or warehouse features.

## Design

Repository type: a TypeScript web application with a PostgreSQL database (the README and `zforge.yaml` stack). Pages are rendered on the server with the shared `layout` and `html` helpers in `src/web/`, as the other pages are. No client-side code is added.

Database: a new migration `db/migrations/014_accounts.sql` (the next number after 013) creates:

- `accounts` (`id` bigserial primary key, `email` text not null, a unique index on `lower(email)`, `password_hash` text not null, `created_at` timestamptz not null default now()).
- `sessions` (`token_hash` text primary key, `account_id` bigint not null references `accounts(id)` on delete cascade, `created_at` timestamptz not null default now(), `expires_at` timestamptz not null).

No existing table changes. The migration runs through the existing `migrate` in `src/db/migrate.ts`.

Code:

- New module `src/accounts/passwords.ts`: `hashPassword(password)` and `verifyPassword(password, stored)` using Node's built-in `crypto.scrypt` with a 16-byte random salt and a 64-byte key, stored as one string that names the algorithm and parameters. Comparison uses `crypto.timingSafeEqual`. No new npm dependency.
- New module `src/accounts/store.ts`: `findAccountByEmail` (case-insensitive match after trimming), `createAccount`, `createSession(accountId)` (returns the raw token, stores its SHA-256 hash, expiry 30 days), `findSessionAccount(token)` (hash lookup, rejects expired rows), `deleteSession(token)`.
- New module `src/accounts/service.ts`: `signIn(pool, email, password)` returns a session token or throws `AppError(401, 'wrong_credentials', ...)`. For an unknown email it still runs `verifyPassword` against a fixed dummy hash, so both failures take the same time. `ensureFirstAccount(pool, env)` runs at startup as described in Goals.
- New routes in `src/accounts/routes.ts`: `POST /api/sign-in`, `POST /api/sign-out`, `GET /sign-in`, `POST /sign-in`. `app.ts` already parses every POST body with `readFields` before the handler runs, so the handlers read `ctx.fields` with `readText` from `src/http/input.ts`. The route module is registered in `src/app.ts` next to the other route modules.
- Login fields: `email` is trimmed and matched case-insensitively. `password` is NOT trimmed and is capped at 1024 characters; an empty or missing field answers 401 `wrong_credentials` (not 400), so both failure cases stay alike.
- Cookies need a small change to the reply path: `Reply` in `src/http/router.ts` gains an optional `headers` field (for `Set-Cookie`), and `send()` in `src/app.ts` writes those headers for JSON, HTML and 303 replies. No other response changes.
- Cookie: `session=<token>; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`. Sign-out sends the same name and `Path=/` with `Max-Age=0`. The `Secure` attribute is not set, because the default address is plain HTTP on 127.0.0.1; see Open questions.
- `src/server.ts`: after `migrate(...)` and before the server listens, call `ensureFirstAccount` with `process.env`. The bootstrap is a single statement, `INSERT ... SELECT ... WHERE NOT EXISTS (SELECT 1 FROM accounts)`, so two processes starting together cannot both insert; the one that inserts nothing logs that accounts exist and carries on. Criterion 8 is tested by calling `ensureFirstAccount` directly, because `createApp` tests do not run `server.ts`.
- `src/web/layout.ts`: no change in this part (no sign-in link is added to the navigation; the sign-in page is reached by its URL).
- `isForeign` in `src/app.ts` only refuses a POST whose `Origin` header names another site; requests without an `Origin` header pass. `SameSite=Lax` on the cookie is the real cross-site guard for these routes.

Settings (read from the environment, never printed or stored):

- `ADMIN_EMAIL` and `ADMIN_PASSWORD`. If only one of the two is set, it is treated as not set, and the startup log says which setting is missing by name, never its value.
- `ADMIN_PASSWORD` is used exactly as given (not trimmed); it counts as set when it is a non-empty string. `ADMIN_EMAIL` is trimmed and lower-cased before it is stored.

Logging: the sign-in code logs only the outcome (`signed in`, `wrong credentials`, `first account created`) with no email address and no password.

Tests: new `test/accounts.test.ts` using `test/helpers/app.ts` and `test/helpers/database.ts`, like the existing route tests. Migration test cases cover the table shapes. Password unit tests cover hash round trip, wrong password and a changed salt.

Docs: `docs/api.md` gets the two API endpoints (`POST /api/sign-in`, `POST /api/sign-out`) with their request and answer shapes. `README.md` gets `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the Settings table, and its sentence "There is no sign-in yet" is changed to say that accounts and sign-in exist but are not yet required.

Repository checks: `bash scripts/test.sh`, the type check and `npm run build` must pass.

## Alternatives

- Store passwords with bcrypt or argon2 from an npm package: rejected for now; it adds a dependency that needs review, and scrypt in Node's standard library meets the requirement. Can be revisited.
- Store the raw session token in the database: rejected; a leaked table would then give live sessions. The hash costs nothing.
- Use JWTs in the cookie: rejected; sign-out could not end a session without a deny-list, and the app already has Postgres.
- Create the first account with a migration that reads settings: rejected; migrations are SQL files and must not read environment values or contain a password.
- Make the sign-in page post JSON to `/api/sign-in` with a script: rejected; the app has no client-side code, and the existing HTML forms post form-encoded data and redirect.

## Acceptance criteria

1. `POST /api/sign-in` with a JSON body `{ "email", "password" }` for a stored account and its correct password answers 200 and a `Set-Cookie` header for `session` with `HttpOnly` and `SameSite=Lax`.
2. `POST /api/sign-in` with a wrong password, with an email that has no account, or with an empty or missing field, answers 401 with error code `wrong_credentials`, and these answers have the same status, body and message.
3. The email match in sign-in ignores letter case and surrounding spaces, and an account's email is stored trimmed and lower-cased.
4. `GET /sign-in` answers 200 with an HTML page whose `<h1>` is "Sign in" and a form with the fields `email` and `password` that posts to `/sign-in`.
5. A valid form submission to `POST /sign-in` sets the `session` cookie and redirects with 303 to `/`; a wrong pair shows the error page with the `wrong_credentials` message and sets no cookie.
6. `POST /api/sign-out` answers 204, deletes the matching `sessions` row and sends a `session` cookie with `Max-Age=0`; a request that carries no session also answers 204.
7. A token whose `sessions` row has passed `expires_at` does not sign in (`findSessionAccount` returns nothing).
8. At startup with no account and both `ADMIN_EMAIL` and `ADMIN_PASSWORD` set, exactly one account with that email is created; a second startup creates nothing more.
9. At startup with at least one account, `ADMIN_EMAIL` and `ADMIN_PASSWORD` do not create or change any account.
10. At startup with either `ADMIN_EMAIL` or `ADMIN_PASSWORD` missing, no account is created, the application starts, and the log names the missing setting without printing any value.
11. The `accounts.password_hash` value is a scrypt string, not the password; no password, `ADMIN_PASSWORD` value or raw session token appears in any table, log line or HTTP response body.
12. `sessions.token_hash` holds the SHA-256 of the cookie token, and a raw token is never stored.
13. Every existing route (pages and `/api/...`) answers as before; no route newly requires a session.
14. `docs/api.md` documents the two API endpoints and `README.md` lists `ADMIN_EMAIL` and `ADMIN_PASSWORD` in its Settings table.
15. `bash scripts/test.sh`, the type check and `npm run build` pass.

## Risks and rollback

- Risk: brute-force guessing of passwords, since failed sign-ins are not limited. Mitigation in this part: scrypt makes each guess costly and both failure cases answer alike. Follow-up, not in this part: a lock-out or rate limit before the pages require sign-in.
- Risk: a weak `ADMIN_PASSWORD` set by the operator. Mitigation: none in code beyond non-empty; the operator sets it. Noted for the deploy owner.
- Risk: a timing difference reveals whether an email exists. Mitigation: a dummy hash check runs for unknown emails (criterion 2 covers the answer; the timing is covered by the same code path).
- Risk: a plain-HTTP deploy sends the cookie without `Secure`. Mitigation: `SameSite=Lax` and `HttpOnly` are set; `Secure` is an open question for the deploy owner.
- Risk: the cookie is sent on a cross-site POST. Mitigation: `SameSite=Lax` is the guard; the existing `isForeign` check refuses only POSTs whose `Origin` names another site.
- Risk: the ticket text has no instructions beyond the requirements; it asks for nothing that changes gates, config or workflows, so none is applied.
- Risk: the change is security-sensitive, which is why the ticket carries the `risk:high` label; the tier stays high.
- Rollback: do not delete `014_accounts.sql` once it has run, because the migrator refuses to start when an applied migration is missing from the folder. Roll back with a forward migration `015_drop_accounts.sql` that drops `sessions` and `accounts`, after the code revert. Until then the tables can stay unused; no existing data changes.
- Risk: expired `sessions` rows are never removed in this part. Follow-up: a periodic cleanup, not in this part.

## Assumptions

- Migrations 001 to 013 are on `main` and used as they are; the new migration is 014.
- The database user can create tables, as the existing migrations already do.
- Accounts are the only identities in this part; there is no role, so the first account can do everything that later sign-in gates allow.
- Session lifetime of 30 days is acceptable for a small internal wholesaler; it is set in one constant so it can change.
- The sign-in page is reached by its URL only; no navigation link is added in this part.
- The ticket's "Desired outcome" (people have an account and can sign in) is met by the bootstrap account plus the sign-in page; creating more accounts is out of scope and is done by an operator through the database until a later part.

## Open questions

- Should the cookie carry `Secure`? It is not set in this part because the default address is plain HTTP on 127.0.0.1; the deploy owner should decide if the application is served over HTTPS.
- Should failed sign-ins be limited before the next part gates the pages? Not in this part, as the ticket does not ask for it.
- Which later part adds the navigation sign-in and sign-out links?
