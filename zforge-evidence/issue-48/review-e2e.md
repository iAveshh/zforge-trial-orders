# End to end: issue-48 (PR 75)

The app ran at http://127.0.0.1:3000 (`review http` reached it). The `browser` use was not needed: no criterion is a page, so no screenshot was taken.

No admin credentials are available to the review, so no admin or staff session could be created live. Criteria that need an admin session are checked by the trusted test run (test-output.txt, all 739 tests passed) and by reading the code.

## Live checks (api)

1. GET /api/me with no session: 401 `sign_in_required`. Criterion 4. PASS.
2. POST /api/accounts with a well-formed body and no session: 401 `sign_in_required`. Criterion 7. PASS.
3. POST /api/accounts with invalid JSON and no session: 400 `invalid_input`. Criterion 8. PASS.
4. POST /api/accounts with invalid fields and no session: 401 `sign_in_required`, not 400. Criterion 8. PASS.
5. POST /api/accounts with a JSON array and no session: 400 `invalid_input`. Criterion 8. PASS.

A probe sign-in with made-up values (POST /api/sign-in) answered 401 `wrong_credentials`, which confirms no admin session was available. It is not counted above.

Not sent live: the 413 body-size check (criterion 8) and any admin-session request (criteria 1, 2, 3, 5, 6 with a staff session, 9, 12). These rest on the passing tests named in `findings.json`.

## Criteria

Criteria 1 to 13 each have a verdict and evidence in `findings.json`: 13 met, 0 not-met, 0 unverified.

Evidence files: none (no screenshots).
