# Sign-in: accounts (issue-47, #47)

## Problem

Anyone who can reach the application can open and change everything. There are no accounts, so nobody can be identified, and no page or API call can be tied to a person. The ticket asks for accounts and a way to sign in and out. This part creates the accounts and the sign-in; it does not yet require a sign-in for any page or API call (the ticket puts that in later parts).

## Goals

- `POST /api/sign-in` with the JSON body `{ "email", "password" }` answers 200 for a correct pair and sets the cookie `session`. A wrong email or a wrong password answers 401 with the error code `wrong_credentials`, the same status, code and message for both.
- `GET /sign-in` shows one page with an email field, a password field and a submit button. Its form posts form-encoded to `POST /sign-in`, which uses the same check as the API; on success it sets the cookie and redirects with 303 to `/`, and on failure it shows the error page with `wrong_credentials`.
- `POST /api/sign-out` ends the session named by the `session` cookie of the request (its row is deleted) and clears the cookie. It answers 204 whether or not a session was present.
- At startup, after the migrations run: when no account exists and both `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set, the application creates the first account from them. When an account already exists, nothing is created or changed. When either setting is missing, no account is created and the application starts as it does today.
- Passwords are stored only as salted scrypt hashes. The session token is stored only as its SHA-256 hash.

## Non-goals

- Requiring a sign-in for any page or API route (the ticket's out-of-scope item; later parts do that). The existing routes keep their behaviour and answers.
- Roles, permissions, or more than one kind of account. Every account is equal in this part.
- Sign-up, password change, password reset, account listing or account deletion.
- Lock-out or rate limiting after failed sign-ins (the product owner confirmed: not in this part; noted under Risks and rollback as a follow-up).
- Navigation links to sign in or out (the product owner confirmed: none asked for now).
- Single sign-on, email verification, or any third-party identity provider.
- Changing the stand-in payment provider, the invoice service or the customer, order or warehouse features.

## Design

Repository type: a TypeScript web application with a PostgreSQL database (the README and `zforge.yaml` stack). Pages are rendered on the server with the shared `layout` and `html` helpers in `src/web/`, as the other pages are. No client-side code is added.

Database: a new migration `db/migrations/014_accounts.sql` (the next number after 013) creates:

- `accounts` (`id` bigserial primary key, `email` text not null, a unique index on `lower(email)`, `password_hash` text not null, `created_at` timestamptz not null default now()).
- `sessions` (`token_hash` text primary key, `account_id` bigint not null references `accounts(id)` on delete cascade, `created_at` timestamptz not null default now(), `expires_at` timestamptz not null).

No existing table changes. The migration runs through the existing `migrate` in `src/db/migrate.ts`.

Passwords (`src/accounts/passwords.ts`):

- `hashPassword(password)` uses Node's built-in `crypto.scrypt`, asynchronous, with a 16-byte salt from `crypto.randomBytes`, `N = 2^14` (16384), `r = 8`, `p = 5`, and a 64-byte key. The stored string names the algorithm and these parameters and holds the salt and key in base64, so the parameters can change later without breaking old hashes.
- `verifyPassword(password, stored)` reads the parameters from the stored string, recomputes the key with them, and compares with `crypto.timingSafeEqual` (equal lengths are checked first).
- The dummy hash used for unknown emails is made once, on first use, with `hashPassword` and the same parameters as above, from a random value that nobody knows.
- No new npm dependency.

Session tokens (`src/accounts/store.ts`):

- The token is 32 random bytes from `crypto.randomBytes`, encoded as base64url. It is the value of the cookie.
- The database stores only its SHA-256 hash, as lower-case hex, in `sessions.token_hash`. The raw token is never stored or logged.
- A session lasts 30 days (`expires_at = now() + 30 days`, one constant so it can change).

Code:

- New module `src/accounts/store.ts`: `findAccountByEmail` (case-insensitive match of the trimmed email), `createAccount` (stores the trimmed, lower-cased email), `createSession(accountId)` (returns the raw token), `findSessionAccount(token)` (hash lookup; a row whose `expires_at` has passed is not returned), `deleteSession(token)`.
- New module `src/accounts/service.ts`: `signIn(pool, email, password)` returns a session token or throws `AppError(401, 'wrong_credentials', ...)`. For an unknown email it still runs `verifyPassword` against the dummy hash, so both failures take about the same time. `ensureFirstAccount(pool, env)` is described under Startup below.
- New routes in `src/accounts/routes.ts`: `POST /api/sign-in`, `POST /api/sign-out`, `GET /sign-in`, `POST /sign-in`. The route module is registered in `src/app.ts` next to the other route modules.
- Reading the sign-in fields. `app.ts` already parses every POST body with `readFields` before the handler runs. The sign-in handlers do not use `readText`, because it trims, answers 400 for an empty field, and would give a different answer from criterion 2. Instead:
  - "Characters" means Unicode code points (`[...value].length`), everywhere in this spec.
  - `email`: when it is a string, it is trimmed; any other value (missing, a number, an object) counts as empty. An empty email, or one longer than 254 characters, answers 401 `wrong_credentials` without a database lookup.
  - `password`: when it is a string of 1 to 1024 characters it is used exactly as sent (not trimmed). An empty value, a value that is not text, or a value longer than 1024 characters answers 401 `wrong_credentials`. No case gets a 400 or any other answer from this check.
- The `session` cookie value is found by splitting the `cookie` header on `;`, trimming each part, and taking the value of the first part whose name is exactly `session` (so `xsession=` and `session_old=` do not match). A missing header, or no such part, gives undefined.
  - A body that is not valid JSON or not a JSON object still gets the existing 400 from `readFields`; that is a malformed request, not a sign-in answer.
- Sign-out must read the cookie. `Context` in `src/http/router.ts` gains a field `session: string | undefined`: the value of the `session` cookie of the request, or undefined when there is none. `src/app.ts` fills it from the `cookie` request header, and only this route reads it. Other routes ignore it.
- Reply side: every variant of `Reply` in `src/http/router.ts` (JSON, page, text and redirect) gains an optional `headers` field (`Record<string, string | string[]>`, used for `Set-Cookie`). `send()` in `src/app.ts` writes those headers for every reply, including the 303 redirect and the 204 of sign-out. No other response changes.
- Cookie on sign-in: `session=<token>; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`. The `Secure` attribute is not set: the product owner confirmed that the application runs on plain HTTP inside.
- Cookie on sign-out: `session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`. It is sent in every case: with or without a session cookie, and whether or not a row was deleted.
- The sign-out handler deletes the `sessions` row whose hash matches the token from the cookie, when there is one, and answers 204 in every case.
- `isForeign` in `src/app.ts` only refuses a POST whose `Origin` header names another site; requests without an `Origin` header pass. `SameSite=Lax` on the cookie is the cross-site guard for these routes.
- `src/web/layout.ts`: no change in this part (no sign-in or sign-out link is added to the navigation).

Startup (`src/server.ts` and `src/accounts/service.ts`):

- `src/server.ts` calls `ensureFirstAccount(pool, process.env)` after `migrate(...)` and before the server listens. If it throws (for example the database fails), the error is not caught, startup stops and the server does not listen, as a failed `migrate` does today.
- Settings: `ADMIN_EMAIL` and `ADMIN_PASSWORD`, read from the environment and never printed or stored.
  - `ADMIN_EMAIL` counts as set only when it is non-empty after trimming. It is trimmed and lower-cased before it is stored.
  - `ADMIN_PASSWORD` counts as set when it is a non-empty string. It is used exactly as given (not trimmed).
  - Both values must fit the sign-in limits, so that the account can sign in: `ADMIN_EMAIL` at most 254 characters, `ADMIN_PASSWORD` at most 1024 characters. A value over its limit is treated as an error at startup: no account is created, the application still starts, and the log names the setting and its limit, never the value.
- Both missing: no account is created, no log line is written, and the application starts as it does today.
- Exactly one missing: no account is created, the application starts, and one log line names the missing setting by its name (for example `ADMIN_PASSWORD is not set; no first account is created`). The line never contains a value.
- Both set and within the limits: the bootstrap runs in one transaction. The password is hashed first, outside the transaction. The transaction then takes a transaction-scoped advisory lock with `pg_advisory_xact_lock` and a key of its own. This deliberately differs from `src/db/migrate.ts`, which takes a session lock and unlocks it by hand: the transaction lock is released by the commit or rollback, so it cannot be left held. The transaction checks whether `accounts` has any row, and inserts the account only when it has none, then commits. Two processes that start together therefore take turns: the second one waits for the lock, sees the account the first one created, and inserts nothing. The unique index on `lower(email)` is a second guard.
- When an account already exists, nothing is created or changed, and one log line says that the first account was not created because accounts exist.
- Criterion 8 and criterion 10 are tested by calling `ensureFirstAccount` directly with a test environment, because `createApp` tests do not run `server.ts`. The concurrent case calls it twice at once.

Logging: the sign-in code logs only the outcome (`signed in`, `wrong credentials`, `first account created`, `accounts exist`) with no email address and no password.

Settings table and docs: `docs/api.md` gets the two API endpoints (`POST /api/sign-in`, `POST /api/sign-out`) with their request and answer shapes. `README.md` gets `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the Settings table, and its sentence "There is no sign-in yet" is changed to say that accounts and sign-in exist but are not yet required.

Tests: new `test/accounts.test.ts` using `test/helpers/app.ts` and `test/helpers/database.ts`, like the existing route tests. Migration test cases cover the table shapes. Password unit tests cover the hash round trip, a wrong password, a changed salt and the stored parameters. Store tests cover the expiry rule and the hash-only storage.

Repository checks: `bash scripts/test.sh`, the type check and `npm run build` must pass.

## Alternatives

- Store passwords with bcrypt or argon2 from an npm package: rejected for now; it adds a dependency that needs review, and scrypt in Node's standard library meets the requirement. Can be revisited.
- Store the raw session token in the database: rejected; a leaked table would then give live sessions. The hash costs nothing.
- Use JWTs in the cookie: rejected; sign-out could not end a session without a deny-list, and the app already has Postgres.
- Create the first account with a migration that reads settings: rejected; migrations are SQL files and must not read environment values or contain a password.
- Create the first account with `INSERT ... WHERE NOT EXISTS` alone: rejected; two processes that start together can both see an empty table, and one of them then fails on the unique index and does not start. The advisory lock in one transaction avoids that.
- Make the sign-in page post JSON to `/api/sign-in` with a script: rejected; the app has no client-side code, and the existing HTML forms post form-encoded data and redirect.

## Acceptance criteria

1. `POST /api/sign-in` with a JSON body `{ "email", "password" }` for a stored account and its correct password answers 200 and a `Set-Cookie` header for `session` with `HttpOnly` and `SameSite=Lax`.
2. `POST /api/sign-in` with a wrong password, with an email that has no account, with an empty or missing email or password, with a password that is not text or longer than 1024 characters, or with an email longer than 254 characters, answers 401 with error code `wrong_credentials`, and these answers have the same status, body and message.
3. The email match in sign-in ignores letter case and surrounding spaces, and an account's email is stored trimmed and lower-cased.
4. `GET /sign-in` answers 200 with an HTML page whose `<h1>` is "Sign in" and a form with the fields `email` and `password` that posts to `/sign-in`.
5. A valid form submission to `POST /sign-in` sets the `session` cookie and redirects with 303 to `/`; a wrong pair shows the error page with the `wrong_credentials` message and sets no cookie.
6. `POST /api/sign-out` with the `session` cookie of a signed-in request answers 204, deletes the matching `sessions` row and sends a `session` cookie with `Max-Age=0`; a request that carries no session cookie, or an unknown one, also answers 204 and sends the same `Max-Age=0` cookie.
7. A token whose `sessions` row has passed `expires_at` does not sign in (`findSessionAccount` returns nothing).
8. At startup with no account and both `ADMIN_EMAIL` and `ADMIN_PASSWORD` set, exactly one account with that email is created; a second startup creates nothing more. Two startups that run at the same time, with no account yet, create exactly one account and neither one fails.
9. At startup with at least one account, `ADMIN_EMAIL` and `ADMIN_PASSWORD` do not create or change any account.
10. At startup with both `ADMIN_EMAIL` and `ADMIN_PASSWORD` missing (or blank `ADMIN_EMAIL`), no account is created, no log line is written about the settings, and the application starts. With exactly one of the two missing, no account is created, the application starts, and the log names the missing setting without printing any value. With a value over its limit (`ADMIN_EMAIL` over 254 or `ADMIN_PASSWORD` over 1024 characters), no account is created, the application starts, and the log names that setting and its limit without printing any value.
11. The `accounts.password_hash` value is a scrypt string, not the password; no password, `ADMIN_PASSWORD` value or raw session token appears in any table, log line or HTTP response body.
12. `sessions.token_hash` holds the SHA-256 of the cookie token, and a raw token is never stored.
13. Every existing route (pages and `/api/...`) answers as before; no route newly requires a session.
14. `docs/api.md` documents the two API endpoints and `README.md` lists `ADMIN_EMAIL` and `ADMIN_PASSWORD` in its Settings table.
15. `bash scripts/test.sh`, the type check and `npm run build` pass.

## Risks and rollback

- Risk: brute-force guessing of passwords, since failed sign-ins are not limited. Mitigation in this part: scrypt makes each guess costly and both failure cases answer alike. Follow-up, not in this part (confirmed by the product owner): a lock-out or rate limit before the pages require sign-in.
- Risk: a weak `ADMIN_PASSWORD` set by the operator. Mitigation: none in code beyond non-empty; the operator sets it. Noted for the deploy owner.
- Risk: a timing difference reveals whether an email exists. Mitigation: a dummy hash check runs for unknown emails (criterion 2 covers the answer; the timing is covered by the same code path).
- Risk: a plain-HTTP deploy sends the cookie without `Secure`. Mitigation: `HttpOnly` and `SameSite=Lax` are set. The product owner confirmed that the application runs on plain HTTP inside, so `Secure` is not set.
- Risk: the cookie is sent on a cross-site POST. Mitigation: `SameSite=Lax` is the guard; the existing `isForeign` check refuses only POSTs whose `Origin` names another site.
- Risk: concurrent startups both try to create the first account. Mitigation: the transaction-scoped advisory lock and the unique index on `lower(email)`; tested by criterion 8.
- Risk: the ticket and the revision text have no instructions beyond the requirements; they ask for nothing that changes gates, config or workflows, so none is applied.
- Risk: the change is security-sensitive, which is why the ticket carries the `risk:high` label; the tier stays high.
- Rollback: do not delete `014_accounts.sql` once it has run, because the migrator refuses to start when an applied migration is missing from the folder. The code can be reverted at any time: with the code reverted and the file kept, the tables stay unused and no existing data changes. To remove the tables, add a forward migration with the next free number (the number after the highest one in `db/migrations` on the default branch at that time) that drops `sessions` and `accounts`, after the code revert.
- Risk: expired `sessions` rows are never removed in this part. Follow-up: a periodic cleanup, not in this part.

## Assumptions

- Migrations 001 to 013 are on `main` and used as they are; the new migration is 014.
- The database user can create tables and take advisory locks, as the existing migrations and the migrator already do.
- Accounts are the only identities in this part; there is no role, so the first account can do everything that later sign-in gates allow.
- A session lasts 30 days, as the product owner confirmed; it is set in one constant so it can change.
- The sign-in page is reached by its URL only; no navigation link is added in this part, as the product owner asked.
- The ticket's "Desired outcome" (people have an account and can sign in) is met by the bootstrap account plus the sign-in page; creating more accounts is out of scope and is done by an operator through the database until a later part.
- The `Context` and `Reply` changes are additive: existing routes do not read the new fields and their answers do not change.

## Open questions

None. The product owner answered the open points in the revision: 30-day sessions, no `Secure` attribute, no failed-sign-in limit in this part, and no navigation links.
