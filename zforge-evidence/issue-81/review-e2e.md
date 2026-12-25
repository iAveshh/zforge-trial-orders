# End to end: issue-81 (PR 86)

App: http://127.0.0.1:3000 (started by zforge; `aiReview.e2e.ready` answered).

## Requests sent

- `review http GET /warehouses` (no session cookie): HTTP 303 to `/sign-in`. The page needs a signed-in session, so the page body could not be read in this run.
- No browser screenshot was taken: without a session it would show the sign-in page only.
- No session token or password from the app log was sent. The run rules say secrets must not go into requests, so the signed-in checks were not made here.

## Criterion by criterion

1. Count paragraph between heading and table. Live page not read (sign-in). Checked in code (pages.ts:10-12) and by the passing test 'shows the count paragraph once...' in the trusted run. Result: pass by code and test, not by the live page.
2. One warehouse reads "1 warehouse". Code pages.ts:7 and passing test at test/warehouses-page.test.ts:195. Result: pass by code and test.
3. No warehouses reads "0 warehouses". Code pages.ts:7 and passing test at test/warehouses-page.test.ts:203. Result: pass by code and test.
4. Number equals table body rows. Code pages.ts:7 and :17 share one list; passing test at test/warehouses-page.test.ts:160-169. Result: pass by code and test.
5. Other pages and existing tests unchanged. Diff touches two files; trusted run exit 0 (test-result.json). Result: pass.
6. Escaping template, no new form or link. Code pages.ts:10 and the diff adds no form, input or link. Result: pass.

The live signed-in check of criteria 1, 2 and 4 is not done in this run. A person can confirm it on the running app with a signed-in browser.

## Counts

Exercised end to end with a pass or a fail: none. Passed and failed counts are both 0; the criteria were checked by code and trusted tests.
