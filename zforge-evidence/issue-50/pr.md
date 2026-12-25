# Sign-in: admin accounts page

## Why
Accounts could only be added through the API, and an account could not be switched off: it stayed usable until someone removed it from the database by hand. An admin needs a page in the browser to see every account, add one, and switch an account off and on again. A switched-off account must stop signing in at once, and its open sessions must stop working.

## What changed
- Migration `016_account_active.sql` adds `accounts.active` (boolean, default true), so every existing account stays on.
- Sign-in refuses an account that is off with the same `wrong_credentials` answer and log line as a wrong password. A session is created only for an active account. The session lookup requires an active account, so a switched-off account loses access on its next request. A switch-off also deletes that account's sessions; switching it on again does not bring them back, and the account signs in again.
- `GET /admin/accounts` (admins only) lists every account with its email, role, customer id and whether it is on or off. It has a form that adds an account with the same rules as `POST /api/accounts`, and a switch for each account other than the signed-in admin's own row.
- The switch is `POST /admin/accounts/:id/active`. An admin cannot switch off their own account. A switch locks the active admin rows in a fixed order, so two admins switching each other off at once cannot leave no active admin.
- The "Accounts" link in the navigation is shown to admins only.
- `docs/api.md` and the accounts paragraph in `README.md` describe the page, its two form posts, the access rule, the `wrong_credentials` answer for an account that is off, and the `not_allowed` answers.

## How verified
- `bash scripts/test.sh` (type check and the full test suite) passed, and `npm run build` passed, in the verify run.
- Existing tests were changed only where the spec says: the column list of `accounts`, the migration 015 test (which now also applies 016), and the staff-session comparison, which exempts only the new admin page, its two posts and the admin link. Every other page is still compared for admin and staff.
- One line per acceptance criterion:
- AC1: test/admin-accounts.test.ts "the admin accounts page", "shows admin every account with its email, role, customer id and on or off state, and no password hash" - passed
- AC2: test/admin-accounts.test.ts "the admin accounts page", "answers a staff or customer session 403 not_allowed, with no account data" - passed
- AC3: test/admin-accounts.test.ts "the add-account form on the admin accounts page", "creates an account from the form and redirects to the page, for a customer and for a blank customer on staff" - passed
- AC4: test/admin-accounts.test.ts "the add-account form on the admin accounts page", "answers each refusal the way POST /api/accounts does for the same input, and creates nothing" - passed
- AC5: test/admin-accounts.test.ts "the switch form on the admin accounts page", "switches an account off and on from the form: 303 to the page, and the state changes" - passed
- AC6: test/admin-accounts.test.ts "switched-off accounts: sign-in and sessions", "answers the same wrong_credentials on both sign-in routes for an account that is switched off" - passed
- AC7: test/admin-accounts.test.ts "switched-off accounts: sign-in and sessions", "refuses a session of an account that is switched off with 401 sign_in_required on the next request"; and "the switch form on the admin accounts page", "signs a switched-off account out: its page redirects to sign-in and GET /api/me answers 401 on the next request" - passed
- AC8: test/admin-accounts.test.ts "admin switches accounts on and off", "removes the sessions of an account when it is switched off, and switching it on does not revive them" - passed
- AC9: test/admin-accounts.test.ts "the switch form on the admin accounts page", "refuses an admin who posts their own id, and the account stays on" - passed
- AC10: test/admin-accounts.test.ts "the switch form on the admin accounts page", "answers an unknown account id 404" - passed
- AC11: test/account-roles-migration.test.ts "migration 015 account roles", "makes an account that existed before migration 016 active" - passed
- AC12: test/admin-accounts.test.ts "the switch form on the admin accounts page", "answers a missing or unknown active value 400 invalid_input, and changes nothing" - passed
- AC13: test/admin-accounts.test.ts "the switch form on the admin accounts page", "answers a staff or customer session 403 before the active value is checked, and changes nothing"; and "the add-account form on the admin accounts page", "answers a staff or customer session 403 before any field is checked, and creates nothing" - passed
- AC14: test/admin-accounts.test.ts "admin switches accounts on and off", "refuses a caller that says admin but is no longer an active admin in the database, with nothing changed" - passed
- AC15: test/admin-accounts.test.ts "the admin accounts page", "shows the Accounts link to an admin only" - passed
- AC16: test/admin-accounts.test.ts "the switch form on the admin accounts page", "sends a request with no session to sign-in"; and "the add-account form on the admin accounts page", "sends a request with no session to sign-in" - passed
- AC17: test/admin-accounts.test.ts "documentation of the admin accounts page", "documents the page, its two posts, the switch-off answer and the refusals in docs/api.md" and "says in README.md that admins manage accounts in the browser and can switch them off and on" - passed
- Manual checks: none. The page has not been looked at in a browser. Its HTML is checked by the HTTP tests, not by eye.
- Not verified: a browser walk-through of the page. The reviewer's AI-review record lists acceptance criteria 1-10 and 12-15 as unverified in its own run, because it had no admin session. Their tests are listed above and passed in the test run, but a person still needs to check them.

## Risk and rollback
Risk is high: the change touches sign-in and sessions. The safeguards are: a switched-off account answers exactly like a wrong password; the session lookup requires an active account, so access ends on the next request even if the session delete is slow; the session insert at sign-in is guarded against a switch-off that is under way; an admin cannot switch off their own account; and the active admin rows are locked in a fixed order, with the caller re-checked under the lock.
Rollback: drop the `active` column. The sessions deleted by a switch-off are gone, and those users sign in again.

## Out of scope
Changing passwords, deleting accounts, a JSON API for listing or switching accounts, showing the accounts list to staff, changes to the customer pages, the order, invoice or return pages, and changes to the sign-in gate rules in `OPEN_ROUTES`.
