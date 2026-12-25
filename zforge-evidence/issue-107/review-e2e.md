# End to end review, issue-107 (round 4)

App: http://127.0.0.1:3000 (started by zforge; the ready check passed). Use: api, browser.

## What was exercised

The run's sign-in sessions did not work: `zforge-work/e2e/app.log` shows `POST /api/sign-in answered 401 wrong_credentials` and "No try-out sessions: sign in is not possible in this run". So no request could be sent with a session cookie.

- `GET /customers` (review http): 303 to `/sign-in`. The page content, signed in, could not be checked. This is not a defect of the change.
- `GET /api/customers` (review http): 401 `sign_in_required`. Criterion 8 is checked against the code and the trusted test instead.
- No screenshot was taken: every page redirects to sign-in without a session.

## Criterion by criterion

The verdicts rest on the code read in the diff and the trusted test run (`test-output.txt`, `test-result.json`), not on a signed-in request. Live signed-in checks of criteria 1 to 8 could not be made in this run.

1. Header order Name, Short, Email, Address: fail not observed. Test passed. Pass (code and test).
2. Short cell equals shortCode(name): pass (code and test).
3. Harbour Hardware gives HH: pass (test).
4. Same code for two customers: pass (test).
5. Empty Short cell for no letters or digits: pass (test).
6. Markup escaped in the Short cell: pass (test and code).
7. Other cells and forms unchanged: pass (diff and test file).
8. GET /api/customers unchanged: pass (diff, test; live request answered 401 with no session).
9. Test and build: pass (`test-result.json` exit 0).

## Counts

No criterion was passed or failed through a live signed-in request in this run, so the counts are zero. The 401 and 303 responses above were checked as expected for no session.
