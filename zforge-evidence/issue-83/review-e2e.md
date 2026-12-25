# End to end: issue-83 (round 3)

The app started at http://127.0.0.1:3000 (`zforge-work/e2e/app.log`), but the review sign-in failed (`POST /api/sign-in answered 401 wrong_credentials`, "No try-out sessions: sign in is not possible in this run"). Every page and API route that the criteria name needs a session, so the signed-in checks could not be run here.

Requests sent:

- `GET /price-lists` (review http): 303 See Other, location `/sign-in`. Not the page under test.
- `GET /api/price-lists` (review http): 401, `sign_in_required`.

No screenshots were taken: both requests were refused before the page rendered.

Criteria, with the check that was actually made:

1. Count sentence between heading and table: not exercised live (blocked). Checked by code (`src/price-lists/pages.ts:53`) and by the test `price list count` > "says how many price lists there are, between the heading and the table", passed in the trusted run. Result: pass by code and test, live blocked.
2. "1 price list" for one list: not exercised live (blocked). Checked by code and the test "says 1 price list, not 1 price lists, when there is one", passed. Result: pass by code and test, live blocked.
3. "0 price lists" with empty-state message and no table: not exercised live (blocked). Checked by code (`pages.ts:53-55`) and the test "says there are 0 price lists and shows no table when there are none", passed. Result: pass by code and test, live blocked.
4. Count equals table rows and API length: not exercised live (blocked). Checked by the two tests in `price list count`, both passed. Result: pass by test, live blocked.
5. Escaped through the html template: checked by reading `src/web/html.ts:12` and `pages.ts:53`. Result: pass by code.
6. No other page, route or doc changes: checked against `zforge-work/changed-files.txt` and `diff.patch`. Result: pass.

Live pass: 0. Live fail: 0. The live checks did not run because the review sign-in failed, so the verdicts rest on the trusted test run and the code.
