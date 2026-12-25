# Sign-in: admin page (issue-50)

## Why
Accounts can only be added through the API, and an account cannot be switched off. An admin needs a page in the browser to list accounts, add one, and switch one off and on again, and a switched-off account must stop signing in at once.

## What changed
Planned, not built yet:
- Migration `016_account_active.sql` adds `accounts.active` (default on).
- Sign-in refuses an account that is off with `wrong_credentials`; the session lookup ends access for a switched-off account on its next request; switching off deletes its sessions.
- `/admin/accounts` (admins only): the list and an add form that follows the `POST /api/accounts` rules, and an on/off switch per account. An "Accounts" link for admins in the navigation.
- Docs: `docs/api.md` and the accounts paragraph in `README.md`.

## How verified
Not built yet. The plan is to run `bash scripts/test.sh`, covering the acceptance criteria in the spec: the page and its routes for admin, staff and customer; the add form against `POST /api/accounts`; switching off and on, including the self-switch refusal and the two-admin race; sign-in and session refusal for a switched-off account; and the migration default.

## Risk and rollback
Tier high: the change touches sign-in and sessions. Lockout is prevented by refusing a self-switch and by locking the active admin rows in a fixed order. Rollback: drop the `active` column; sessions deleted by a switch-off are gone and users sign in again.

## Out of scope
Changing passwords, deleting accounts, a JSON API for accounts, showing the accounts list to staff, and changes to customer pages or the sign-in gate rules.
