# Sign-in: accounts (issue-47, #47)

## Why

Anyone who can reach the application can open and change everything. This change adds accounts and a way to sign in and out, so that later parts can require a sign-in.

## What changed

Planned, not built yet:

- A migration (`014_accounts.sql`) adds the `accounts` and `sessions` tables.
- Accounts store salted scrypt password hashes (N=2^14, r=8, p=5); sessions store the SHA-256 of a 32-byte random cookie token that lasts 30 days.
- `POST /api/sign-in`, `POST /api/sign-out`, `GET /sign-in` and `POST /sign-in` are added. A wrong email or password gives the same 401 `wrong_credentials` answer.
- At startup, the first account is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD` when no account exists and both are set, inside one transaction with an advisory lock so that two processes starting together cannot both create it.
- No page or API route requires a sign-in yet.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh`, the type check and `npm run build`, with tests for the sign-in answers, the cookie, sign-out, the expiry of a session, the first-account rules (including two startups at the same time) and the absence of passwords and tokens from the database and the logs.

## Risk and rollback

Risk: no limit on failed sign-ins yet; scrypt and identical failure answers reduce the risk. Rollback: revert the code commit and keep `014_accounts.sql`, because the migrator refuses to start when an applied migration is missing from the folder. With the code reverted the tables stay unused and no existing data changes. To remove the tables, add a forward migration with the next free number that drops `sessions` and `accounts`.

## Out of scope

- Requiring a sign-in for any page or API route (later parts).
- Roles, sign-up, password change or reset, rate limiting, and navigation links to sign in or out.
