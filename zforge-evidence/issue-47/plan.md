# Plan: sign-in and accounts (issue-47, PR 74)

## Overview

Implements `zforge-evidence/issue-47/spec.md` as approved. Accounts and sessions are added in migration `014_accounts.sql`. Passwords use `crypto.scrypt` and session tokens are stored as SHA-256 hashes. The sign-in API, the sign-in page, sign-out and the first-account bootstrap are added. No route is made to require a session. Tier: high.

Every task below starts with a failing test in `test/accounts.test.ts` (created in task 1), then the code, then the verification. Each task ends with the full suite green: `bash scripts/test.sh` runs typecheck, all tests and the invoice-service tests. The build command `npm run build` runs in the last task.

Project commands used by this plan: `bash scripts/test.sh` (stack.testCommand), `npm run build` (stack.buildCommand). Database connection values come from the environment through the existing `databaseUrl()` in `src/db/url.ts`. They are never hard-coded.

## Revision notes (feedback from iAveshh, 2026-12-24T23:04:18Z)

The tasks and the design are kept. The five points of the feedback are applied:

1. An email that contains a zero byte is refused by `signIn` like an email that is too long: 401 `wrong_credentials` with no lookup (task 4, task 6 test). `ADMIN_EMAIL` with a zero byte is handled at startup (see decisions).
2. A test shows the password is used exactly as sent (task 4).
3. Tests check that no captured `console.log` or `console.error` line of `signIn` holds the email, the password or the token; the body of a good sign-in is exactly `{ "ok": true }` (tasks 4 and 6).
4. `ensureFirstAccount` uses `inTransaction` from `src/db/pool.ts`; the lock is the first query inside it; the log line is written after it returns (task 4).
5. `docs/api.md` gets the `wrong_credentials` row in the Errors table and the two new calls are added to the rows that apply (task 7).

## Decisions taken where the spec is silent

- Sign-in success body for `POST /api/sign-in`: `{ "ok": true }`, status 200. Documented in `docs/api.md`.
- A non-string `email` (missing, number, object) counts as empty, as the spec says. `signIn` checks `typeof email === 'string'` before it trims.
- An email that contains a zero byte (`\u0000`), after trimming, is refused in `signIn` with 401 `wrong_credentials` and no lookup. PostgreSQL refuses a zero byte in text (error 22021), which would otherwise answer 500 `internal_error`.
- `ADMIN_EMAIL` that contains a zero byte is treated as a setting that cannot be stored: no account is created, the application starts, and the log names `ADMIN_EMAIL` and says it contains a zero byte, never the value. Without this the insert would fail and stop startup.
- Blank `ADMIN_EMAIL` with `ADMIN_PASSWORD` set is "exactly one missing": one log line naming `ADMIN_EMAIL`, no account. Both blank or missing: no log. This follows the spec's own rule that a blank value is not set; the spec's criterion 10 parenthetical is read as the both-missing case. The plan's tests follow this reading.
- `verifyPassword` returns false when `scrypt` throws on malformed parameters (for example a non-numeric N), as well as on a malformed shape.
- Sign-out and sign-in cookies use the exact strings in the spec (`Path=/; HttpOnly; SameSite=Lax`, `Max-Age=2592000` on sign-in, `Max-Age=0` on sign-out, no `Secure`).
- The spec's reply side needs a no-content answer for the 204 of sign-out. `Reply` gains one variant `{ status: 204; empty: true; headers?: ... }`. `send()` checks `'empty' in reply` before the other variants, so it is not mistaken for a page.
- An empty `session=` cookie value is treated as no cookie (`undefined`).
- The password hash string is `scrypt$N=16384$r=8$p=5$<salt base64>$<key base64>`. `verifyPassword` returns false, and does not throw, for a malformed stored string.
- `scrypt` is called with `maxmem: 64 * 1024 * 1024` so the parameters never hit Node's default memory limit.
- Advisory lock key for the bootstrap: `ACCOUNTS_LOCK = 7_316_205`. It differs from `LOCK = 7_316_204` in `src/db/migrate.ts`. The lock is taken with `pg_advisory_xact_lock` inside the `inTransaction` helper, so it is released by the commit or the rollback.
- Pages live in `src/accounts/pages.ts`, as the other features keep their pages in `pages.ts`. The sign-in page uses `layout('Sign in', ...)`, so its `<h1>` is "Sign in".

## Tasks

### Task 1: migration 014 and the test file

Files: `db/migrations/014_accounts.sql` (new), `test/accounts.test.ts` (new).

Failing test first, in `test/accounts.test.ts`, using `createTestDatabase` from `test/helpers/database.ts`:
- `accounts` has columns `id` (bigint, primary key), `email` (text, not null), `password_hash` (text, not null), `created_at` (timestamptz, not null, default now()).
- `sessions` has columns `token_hash` (text, primary key), `account_id` (bigint, not null, foreign key to `accounts(id)` with on delete cascade), `created_at` (timestamptz, not null, default now()), `expires_at` (timestamptz, not null).
- `pg_indexes` has a unique index whose definition is `lower(email)` on `accounts`.
- Deleting an account deletes its sessions.

Verify: `bash scripts/test.sh` fails on the new tests before the migration exists, and passes after it.

Implementation, `db/migrations/014_accounts.sql`:
```sql
CREATE TABLE accounts (
  id bigserial PRIMARY KEY,
  email text NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX accounts_email_lower_key ON accounts (lower(email));
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  account_id bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
```
No existing table changes.

Commit message: `Add accounts and sessions tables (issue-47)`

### Task 2: password hashing

Files: `src/accounts/passwords.ts` (new), `test/accounts.test.ts` (extended).

Failing tests first, unit style, in `test/accounts.test.ts`:
- `hashPassword` then `verifyPassword` with the same password returns true.
- A wrong password returns false.
- Two hashes of the same password differ (the salt is random).
- The stored string starts with `scrypt$N=16384$r=8$p=5$` and holds the base64 salt and key. The salt is 16 bytes and the key is 64 bytes.
- `verifyPassword` reads the parameters from the stored string: a hash made with other parameters written into the string still verifies, and a changed salt fails.
- A malformed stored string returns false.
- The dummy hash exported as `dummyHash()` is computed once (two calls return the same promise result) and is a valid stored string.

Implementation:
- `hashPassword(password: string): Promise<string>` uses `randomBytes(16)` and `scrypt(password, salt, 64, { N: 16384, r: 8, p: 5, maxmem: 64 * 1024 * 1024 })`, promisified.
- `verifyPassword(password: string, stored: string): Promise<boolean>` parses the string, recomputes the key with the stored parameters, and compares with `timingSafeEqual` after checking that the lengths are equal.
- `dummyHash(): Promise<string>` caches one `hashPassword` promise, made from `randomBytes(32)` that nobody sees.
- No new npm dependency.

Verify: `bash scripts/test.sh` passes.

Commit message: `Add scrypt password hashing (issue-47)`

### Task 3: account and session store

Files: `src/accounts/store.ts` (new), `test/accounts.test.ts` (extended).

Failing tests first:
- `createAccount(pool, email, passwordHash)` stores the trimmed, lower-cased email.
- `findAccountByEmail` matches ignoring letter case and surrounding spaces, and returns undefined when there is no match.
- `createSession(pool, accountId)` returns a token of 43 base64url characters (32 random bytes). The table holds `token_hash` equal to the lower-case hex SHA-256 of the token, and the raw token appears in no column of `sessions`.
- `findSessionAccount(pool, token)` returns the account for a live session and undefined for an unknown token.
- A session whose `expires_at` has passed (set in the test with `UPDATE sessions SET expires_at = now() - interval '1 second'`) returns undefined.
- `deleteSession(pool, token)` removes the row whose hash matches, and does nothing for an unknown token.

Implementation:
- `SESSION_DAYS = 30` as one constant. `createSession` sets `expires_at = now() + make_interval(days => $2)`.
- `createSession` generates `randomBytes(32).toString('base64url')`, stores `createHash('sha256').update(token).digest('hex')`, and returns the token.
- The token is never logged.

Verify: `bash scripts/test.sh` passes.

Commit message: `Add account and session store (issue-47)`

### Task 4: sign-in service and first-account bootstrap

Files: `src/accounts/service.ts` (new), `test/accounts.test.ts` (extended).

Failing tests first:
- `signIn` with the correct pair returns a token. With a wrong password, with an unknown email, with an empty or missing email, with an email that is not text (for example the number `123` or an object), with an email that contains a zero byte (for example `"a\u0000@example.com"`), with an empty, missing or non-text password, with a password over 1024 characters, and with an email over 254 characters, it throws an `AppError` with status 401 and code `wrong_credentials`, and all of them give the same message. For the zero-byte email the test also checks that the error is the `AppError` and not a database error, which shows that no lookup ran.
- The email is matched ignoring case and spaces (criterion 3).
- Password is used exactly as sent: an account made with the password `" secret "` signs in with `" secret "` and returns a token; `"secret"` for the same account throws the 401 `wrong_credentials` with the same message.
- Log check for `signIn`: with `vi.spyOn(console, 'log')` and `console.error`, a success and a failure each run; no captured line holds the email, the password or the returned token.
- `ensureFirstAccount(pool, env)`:
  - Both settings set and no account: one account with the trimmed, lower-cased `ADMIN_EMAIL`. A second call creates nothing more.
  - Two calls at once, `Promise.all([ensureFirstAccount(...), ensureFirstAccount(...)])`, with no account: both resolve and the table holds exactly one account.
  - At least one account already exists: the settings change nothing (email and hash unchanged).
  - Both settings missing (or blank): no account, no log call (`vi.spyOn(console, 'log')` and `console.error` not called).
  - Exactly one missing, including `ADMIN_EMAIL` blank with `ADMIN_PASSWORD` set: no account, and one log line names the missing setting, for example `ADMIN_PASSWORD is not set; no first account is created`. The line contains neither value.
  - `ADMIN_EMAIL` over 254 characters, `ADMIN_PASSWORD` over 1024 characters, or `ADMIN_EMAIL` containing a zero byte: no account, and the log names the setting and its limit (or the zero byte), never the value.
  - `password_hash` is a scrypt string and not the password; no captured log line contains the password or the email.

Implementation:
- `signIn(pool, email, password)`:
  - A non-string email counts as empty. Otherwise trim it. If the email is empty, over 254 characters, or contains a zero byte, or the password is not a string, is empty or is over 1024 characters (counted with `[...value].length`), throw `AppError(401, 'wrong_credentials', 'The email or password is wrong')` without a database lookup.
  - Look up the account. When there is none, run `verifyPassword(password, await dummyHash())` and throw the same error.
  - When the password does not verify, throw the same error. On success, create a session and return its token. Log only `signed in` or `wrong credentials`.
- `ensureFirstAccount(pool, env)`:
  - `email` is `env.ADMIN_EMAIL` trimmed. The email counts as set when non-empty. The password counts as set when it is a non-empty string.
  - Neither set: return with no log.
  - Exactly one set: log the name of the missing setting and return.
  - Both set: check the limits (254 and 1024 characters, counted with `[...value].length`) and the zero byte in the email. Over a limit or with a zero byte: log the setting and its limit (or the zero byte) and return.
  - Both within limits: hash the password first (outside the transaction). Then:
    ```ts
    const created = await inTransaction(pool, async (client) => {
      await client.query('SELECT pg_advisory_xact_lock($1)', [ACCOUNTS_LOCK]); // first query inside the transaction
      const { rows } = await client.query('SELECT EXISTS (SELECT 1 FROM accounts) AS exists');
      if (rows[0].exists) return false;
      await client.query('INSERT INTO accounts (email, password_hash) VALUES ($1, $2)', [email.toLowerCase(), hash]);
      return true;
    });
    console.log(created ? 'first account created' : 'accounts exist; first account not created');
    ```
  - `inTransaction` (in `src/db/pool.ts`) does the BEGIN, COMMIT and ROLLBACK, and throws away a connection that cannot roll back. The lock is released by the commit or the rollback. A failure is rethrown and no log line is written.
  - The log line is written after `inTransaction` returns, never inside it.

Verify: `bash scripts/test.sh` passes.

Commit message: `Add sign-in service and first account bootstrap (issue-47)`

### Task 5: reply headers, session in the context, cookie reading

Files: `src/http/router.ts`, `src/app.ts`, `src/accounts/cookie.ts` (new), `test/accounts.test.ts` (extended).

Failing tests first:
- `readSessionCookie` on `undefined` returns undefined. On `"a=1; session=abc; b=2"` it returns `abc`. On `"xsession=abc"` and `"session_old=abc"` it returns undefined. On `"session="` it returns undefined. With two `session` parts, the first one is returned.
- Task 5 adds no route, so the `headers` merge and the 204 `empty` branch of `send()` have no test of their own until task 6. The existing suite stays green in task 5 (the typecheck covers the new types, and no existing route uses the new branches); the headers merge and the 204 branch are first exercised and asserted by the route tests in task 6 (sign-in cookie, sign-out 204 and its cookie).

Implementation:
- `src/http/router.ts`:
  - `Context` gains `session: string | undefined`.
  - Each `Reply` variant (json, page, text, redirect) gains `headers?: Record<string, string | string[]>`.
  - Add `| { status: 204; empty: true; headers?: Record<string, string | string[]> }`.
- `src/app.ts`:
  - `send()`: check `'redirect' in reply`, then `'empty' in reply` (writes `response.writeHead(204, headers).end()`), then `'text' in reply`, then the json/page branch. Merge `reply.headers` into the headers of every branch.
  - Pass `session: readSessionCookie(request.headers.cookie)` into `handle`.
- `src/accounts/cookie.ts`: `readSessionCookie(header: string | undefined): string | undefined`, splitting on `;`, trimming, matching the name exactly `session`, and returning undefined for an empty value. Also export `sessionCookie(token)` and `clearedSessionCookie()` with the exact strings from the spec.
- Direct `Context` construction in the tests: run `grep` for `invoiceServiceUrl:` in `test/` (a search, not a project command). For each file it lists that builds a `Context`, add `session: undefined` to that object. If the search finds none, make no change and note it in the commit.

Verify: `bash scripts/test.sh` passes, which includes the typecheck of the new fields and every existing route test.

Commit message: `Carry session cookie and reply headers through the router (issue-47)`

### Task 6: routes and pages

Files: `src/accounts/routes.ts` (new), `src/accounts/pages.ts` (new), `src/app.ts` (register), `test/accounts.test.ts` (extended).

Failing tests first. Use `startApp` from `test/helpers/app.ts`, and `fetch` directly where the headers are needed (the helper does not return headers):
- Criterion 1: `POST /api/sign-in` with the correct JSON pair answers 200, and `set-cookie` starts with `session=` and contains `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=2592000`. The body is exactly `{ "ok": true }` (parsed object deep-equals `{ ok: true }`, and the raw body text holds no token), so the token is only in the cookie.
- Criterion 2: wrong password, unknown email, empty email, missing email, email with a zero byte (JSON `"a\u0000@example.com"`), empty password, non-text password (e.g. `123`), 1025-character password and 255-character email each answer 401 with `code` `wrong_credentials` and the same body text. Compare the response bodies as text.
- Criterion 4: `GET /sign-in` answers 200, HTML contains `<h1>Sign in</h1>`, a `form` with `method="post"` and `action="/sign-in"`, an `input` named `email` and an `input` named `password` with `type="password"`.
- Criterion 5: `POST /sign-in` (form-encoded, with `origin` header as the helper does) with the correct pair answers 303 with `location: /` and a `set-cookie` for `session`. A wrong pair answers 401, the page has `data-code="wrong_credentials"`, and there is no `set-cookie`.
- Criterion 6: `POST /api/sign-out` with the cookie from a sign-in answers 204, the `sessions` row is deleted (count is 0), and the response has `set-cookie` with `Max-Age=0`. Without a cookie, and with an unknown token, it also answers 204 with the same `Max-Age=0` cookie.
- The sign-in API returns the session token in the cookie; the token's hash is in `sessions.token_hash` (criterion 12).
- Criterion 13: `GET /` and `GET /api/products` still answer 200 with no cookie (the existing suite covers this; add one assertion here).

Implementation:
- `src/accounts/pages.ts`: `signInPage(error?: string)` returns `layout('Sign in', html`<form class="fields" method="post" action="/sign-in">` with `<label>Email <input name="email" type="email" autocomplete="username" required></label>`, `<label>Password <input name="password" type="password" autocomplete="current-password" required></label>`, `<button type="submit">Sign in</button></form>`)`. Plain HTML, no script.
- Route handler shape: follow an existing route module in `src/` (the `Route` type and the `ctx`, `fields` and `pool` pattern used there, and the `failure()` renderer for page errors). Do not invent a new pattern.
- `src/accounts/routes.ts` exports `accountRoutes: Route[]`:
  - `GET /sign-in` returns `{ page: signInPage() }`.
  - `POST /sign-in` calls `signIn(pool, fields.email, fields.password)` (values as read by `readFields`, untrimmed; the service does the trimming), then returns `{ redirect: '/', headers: { 'set-cookie': sessionCookie(token) } }`. A failure is an `AppError` and is rendered by `failure()`.
  - `POST /api/sign-in` returns `{ status: 200, json: { ok: true }, headers: { 'set-cookie': sessionCookie(token) } }`.
  - `POST /api/sign-out` deletes the session when `ctx.session` is defined, and returns `{ status: 204, empty: true, headers: { 'set-cookie': clearedSessionCookie() } }`.
  - The sign-in handlers do not use `readText`. The service reads the fields as the spec describes.
- `src/app.ts`: add `...accountRoutes` to the route list, after `...emailRoutes`.

Verify: `bash scripts/test.sh` passes.

Commit message: `Add sign-in page, sign-in and sign-out routes (issue-47)`

### Task 7: startup and documentation

Files: `src/server.ts`, `docs/api.md`, `README.md`.

Failing tests first, in `test/accounts.test.ts`:
- The bootstrap is already covered by task 4 tests. This adds one check that `src/server.ts` calls `ensureFirstAccount` after `migrate` (read the file text and check the order of the two calls with `indexOf`). This keeps the startup order tested without starting a server.
- Criterion 14, automated: read `README.md` and `docs/api.md` as text and assert that `README.md` contains `ADMIN_EMAIL` and `ADMIN_PASSWORD`, and that `docs/api.md` contains `POST /api/sign-in`, `POST /api/sign-out` and a `wrong_credentials` row in the Errors table. The test fails before the docs change and passes after it.

Implementation:
- `src/server.ts`: import `ensureFirstAccount` from `./accounts/service.js`. Add `await ensureFirstAccount(pool, process.env);` after the `await migrate(...)` line and before `createApp`/`listen`. Do not catch its error, so a failed bootstrap stops startup as a failed `migrate` does.
- `docs/api.md`:
  - Document `POST /api/sign-in` (request `{ "email", "password" }`, answer 200 `{ "ok": true }` with the `session` cookie, or 401 `wrong_credentials`) and `POST /api/sign-out` (answer 204, cookie cleared). Follow the existing section format in that file.
  - Errors table (the "Errors" section lists every code with its calls):
    - Add the row `wrong_credentials` | 401 | The email or password is wrong on sign-in. The same answer for an unknown email, a wrong password and a malformed field. | `POST /api/sign-in`, placed after the `not_found` row.
    - Add `POST /api/sign-in` and `POST /api/sign-out` to the `foreign_origin` row (every POST passes the origin check).
    - Add `POST /api/sign-in` and `POST /api/sign-out` to the `invalid_input` row (a body that is not JSON or not a JSON object).
    - Add `POST /api/sign-in` and `POST /api/sign-out` to the `too_large` row (a body over 102,400 bytes).
    - Add `POST /api/sign-in` and `POST /api/sign-out` to the `internal_error` row (a database failure).
- `README.md`: add `ADMIN_EMAIL` and `ADMIN_PASSWORD` to the Settings table with a short description (used only to create the first account when none exists). Replace the sentence "There is no sign-in yet" with a sentence that says accounts and sign-in exist but are not yet required by any page or API route.

Verify: `bash scripts/test.sh` passes, including the criterion 14 test. Read `README.md` and `docs/api.md` to confirm the changes, and check that each of the five Errors rows lists the two new calls.

Commit message: `Start the first-account bootstrap and document sign-in (issue-47)`

### Task 8: build and final check

Files: none changed unless the build finds a fault.

Run `bash scripts/test.sh` once more (all tests, typecheck, invoice service), then `npm run build`. Both must pass. Walk the spec's acceptance criteria 1 to 15 against the tests and report any criterion not covered by a test.

Commit message, only if a fix was needed: `Fix build of sign-in (issue-47)`

## Acceptance criteria mapping

- 1: task 6 (sign-in API cookie, body `{ "ok": true }`).
- 2: tasks 4 and 6 (the same 401 for every case, including the zero-byte email).
- 3: task 4 (email matching) and task 3 (stored form).
- 4, 5: task 6 (sign-in page and form).
- 6: task 6 (sign-out).
- 7: task 3 (expiry).
- 8: task 4 (first account, concurrent start).
- 9: task 4 (accounts exist).
- 10: task 4 (missing, over-limit and zero-byte settings, log content).
- 11: tasks 2, 4 and 6 (hash stored; no secret in `signIn` or `ensureFirstAccount` logs, or in bodies).
- 12: task 3 and task 6 (hash-only session storage).
- 13: task 6 (existing routes unchanged) and task 5 (existing suite green).
- 14: task 7 (README and the `docs/api.md` Errors table).
- 15: task 8.

## Risks

- Brute-force guessing is not limited in this part (spec, confirmed by the owner).
- Concurrent startup: the advisory lock and the unique index on `lower(email)` (task 4 test).
- Node scrypt memory: `maxmem` is set explicitly (task 2).
