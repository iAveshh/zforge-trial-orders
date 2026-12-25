# End to end, round 2 (issue-48, PR 75)

The app was running at http://127.0.0.1:3000 (zforge-work/e2e/app.log shows it started). Requests were sent with `node .zforge/zforge.mjs review http` and screenshots with `review screenshot`.

## Exercised live

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Criterion 4: `GET /api/me` with no session returns 401 `sign_in_required` | pass | HTTP 401, body `{"error":{"code":"sign_in_required"}}` |
| 2 | Criterion 7: `POST /api/accounts` with a valid body and no session returns 401 `sign_in_required` | pass | HTTP 401, same code (request body zforge-work/review/data/valid.json) |
| 3 | Criterion 8: a JSON array body to `POST /api/accounts` with no session returns 400 `invalid_input`, before the session check | pass | HTTP 400, `The body must be a JSON object` |
| 4 | Criterion 8: invalid fields (role `owner`, empty email) with no session return 401, not 400 | pass | HTTP 401 `sign_in_required` (request body zforge-work/review/data/badfields.json) |
| 5 | Sign-in page renders with the unchanged form (no criterion; checks the browser use) | pass | review-e2e-1.png |

## Not exercised live

An admin, staff or customer session would need credentials for an account that I do not have in this run, so criteria 1, 2, 3, 5, 6 and 9 (their admin, 403 and 409 paths) were checked by the trusted test run (test-output.txt: all listed tests passed), not by live requests. The 413 body path of criterion 8 is covered by the same passing test, not sent live.

## Totals

Live checks: 5 passed, 0 failed.
