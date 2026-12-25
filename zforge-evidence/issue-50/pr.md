# Add an admin accounts page with switch-off

## Why

Accounts could only be added through the API, an admin could not see them in the browser, and an account stayed usable until someone removed it from the database by hand. This change lets an admin see every account, add one from a form, and switch an account off and on again, with an off account unable to sign in and its open sessions ending on their next request.

## What changed

- A migration adds an `active` flag to accounts, on by default, so every existing account stays on.
- Sign-in refuses an account that is off with the same answer and log line as a wrong password. Sign-in and session creation are guarded against a switch-off that runs at the same moment.
- Session lookup only finds sessions of active accounts. A switch-off deletes that account's sessions in the same transaction, so switching it on again does not bring them back.
- A new page at `/admin/accounts`, for admins only, lists every account with its email, role, customer and on or off state. It never shows a password or hash.
- The page has a form to add an account. It calls the same service function as `POST /api/accounts`, so both give the same answers.
- Each account has a switch to turn it on or off. An admin cannot switch off their own account. The switch uses a fixed lock order, so two admins switching each other off at the same time cannot leave no active admin.
- The "Accounts" link in the navigation is shown to admins only.
- `docs/api.md` and the accounts paragraph in `README.md` describe the page, its two form posts and the answers.

## How verified

The test command (`bash scripts/test.sh`) and `npm run build` both passed in the workflow's test run recorded with this change. The tests cover each acceptance criterion below, including the staff and customer refusals, the same-answer check against `POST /api/accounts`, the race cases and the lock order.

- AC1: test/admin-accounts.test.ts "lists every account with id, email, role, customerId and active, and no password hash" - passed
- AC2: test/admin-accounts.test.ts "answers a staff or customer session 403 not_allowed, with no account data" - passed
- AC3: test/admin-accounts.test.ts "creates an account from the form and redirects to the page, for a customer and for a blank customer on staff" - passed
- AC4: test/admin-accounts.test.ts "answers each refusal the way POST /api/accounts does for the same input, and creates nothing" - passed
- AC5: test/admin-accounts.test.ts "switches an account off and on from the form: 303 to the page, and the state changes" - passed
- AC6: test/admin-accounts.test.ts "refuses a switched-off account with its correct password, with the same error and log line as a wrong password" and "answers the same wrong_credentials on both sign-in routes for an account that is switched off" - passed
- AC7: test/admin-accounts.test.ts "refuses a session of an account that is switched off with 401 sign_in_required on the next request" and "signs a switched-off account out: its page redirects to sign-in and GET /api/me answers 401 on the next request" - passed
- AC8: test/admin-accounts.test.ts "removes the sessions of an account when it is switched off, and switching it on does not revive them" - passed
- AC9: test/admin-accounts.test.ts "refuses an admin who posts their own id, and the account stays on" - passed
- AC10: test/admin-accounts.test.ts "answers an unknown account id 404" - passed
- AC11: test/account-roles-migration.test.ts "makes an account that existed before migration 016 active" - passed
- AC12: test/admin-accounts.test.ts "answers a missing or unknown active value 400 invalid_input, and changes nothing" - passed
- AC13: test/admin-accounts.test.ts "answers a staff or customer session 403 before the active value is checked, and changes nothing" and "answers a staff or customer session 403 before any field is checked, and creates nothing" - passed
- AC14: test/admin-accounts.test.ts "refuses a caller that says admin but is no longer an active admin in the database, with nothing changed" - passed
- AC15: test/admin-accounts.test.ts "shows the Accounts link to an admin only" - passed
- AC16: test/admin-accounts.test.ts "sends a request with no session to sign-in" (one for each new route) - passed
- AC17: test/admin-accounts.test.ts "documents the page, its two posts, the switch-off answer and the refusals in docs/api.md" and "says in README.md that admins manage accounts in the browser and can switch them off and on" - passed

Not verified: no person has checked the page by hand in a browser. The AI reviewer could not check acceptance criteria 1-10 and 12-15 with an admin session of its own, so the approver should check them, or accept the review with the override.

## Risk and rollback

- Lockout: an admin cannot switch off their own account. The active admins are locked in a fixed order inside the switch, and the caller is checked again under that lock, so at least one active admin who can sign in remains.
- Sessions: the lookup filter and the session delete end access at once. A failure of the delete still leaves access closed, because of the filter.
- Enumeration: a switched-off account answers exactly as a wrong password does.
- Rollback: the code and the migration roll back together. Revert the code and drop the `active` column in the same step: code that does not check `active` would let a switched-off account sign in again. Sessions deleted by a switch-off are gone, and users sign in again.

## Out of scope

- Changing passwords.
- Deleting accounts.
- A JSON API for listing or switching accounts.
- Any change to the customer pages, the order, invoice or return pages, or the sign-in gate rules.
- Showing the accounts list to staff.
