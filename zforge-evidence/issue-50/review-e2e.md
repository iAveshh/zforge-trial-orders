# End to end check, round 3 (issue-50, PR 77)

App at http://127.0.0.1:3000 (`aiReview.e2e.use`: api, browser). No admin, staff or customer credentials were available to the reviewer, so no session was created and no account was changed. Admin-session checks rest on the trusted test run (test/admin-accounts.test.ts, 34 tests, and test/account-roles-migration.test.ts, all passed in zforge-evidence/issue-50/test-output.txt), which drives the same routes through the app with real sessions.

## Live requests (api and browser)

1. Criterion 16, `GET /admin/accounts` with no session: HTTP 303, location `/sign-in`. PASS
2. Criterion 16, `POST /admin/accounts/1/active` with no session (`active=off`): HTTP 303, location `/sign-in`, handler not run. PASS
3. Criterion 16 and 13, `POST /admin/accounts` with no session (email, password, role=staff): HTTP 303, location `/sign-in`, nothing created. PASS
4. Criterion 15, sign-in page, no session (review-e2e-1.png): the navigation has no Accounts link. PASS (the admin-only link itself is covered by the trusted test)
5. Criterion 6, `POST /api/sign-in` with an unknown email: HTTP 401, `wrong_credentials`, "The email or password is wrong". PASS (the switched-off account case is covered by the trusted test)

## Criteria checked by the trusted test run only

Criteria 1 to 5, 7 to 10, 12 to 14: each has a named test in test/admin-accounts.test.ts that passed, and the code in the change matches the spec (see findings.json for the evidence line of each).

## Result

Live: 5 passed, 0 failed. Screenshot: review-e2e-1.png.
