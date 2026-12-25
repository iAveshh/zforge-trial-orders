# Sign-in: admin page (issue-50)

## Why

Accounts can only be added through the API. An admin needs a page in the browser to see the accounts, add one, and switch one off or on; an account that is off must not sign in and its open sessions must stop working at once.

## What changed

Planned, not built yet:
- Migration `015_account_active.sql` adds an `active` flag to accounts (default on).
- Sign-in refuses an account that is off with the same answer as a wrong password; session lookup requires an active account; switching off deletes the account's sessions.
- `GET /admin/accounts` lists the accounts and has the add form; `POST /admin/accounts` adds an account with the rules of `POST /api/accounts`; `POST /admin/accounts/:id/active` switches an account on or off. Only admins may use them; an admin cannot switch off their own account.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh` with tests for the list and add page by role, the switch on and off, the refused sign-in of an off account, the end of its sessions on the next request, the self-switch refusal and the migration default.

## Risk and rollback

Risk tier high: the change touches sign-in and sessions. Rollback: drop the `active` column; sessions deleted by a switch-off are not restored, and users sign in again.

## Out of scope

Changing passwords; deleting accounts; a JSON API for the list or the switch; staff access to the page.
