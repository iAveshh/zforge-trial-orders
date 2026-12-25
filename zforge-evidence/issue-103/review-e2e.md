# End to end review, issue-103 (PR 118)

The app ran at http://127.0.0.1:3000 (`aiReview.e2e.ready`). Requests went through `node .zforge/zforge.mjs review http`, signed in as the review admin where a session was needed. Log lines are read from `zforge-work/e2e/app.log` (lines 22 to 29, the lines written by these requests). No screenshots were taken: the criteria concern the log, not the page.

## Criterion by criterion

- Criterion 1 (one line per answered request, four fields, whole ms): pass. GET /api/orders 200 (line 22); GET /api/me?token=probe-xyz 200 (line 23). Each line has method, path, status, integer ms.
- Criterion 2 (GET /health writes no line): pass. GET /health answered 200 `{"status":"ok","database":"ok","invoiceService":"ok"}`; no /health line in app.log. HEAD /health is logged (line 28).
- Criterion 3 (no query, body, header, cookie, session or unmatched text): pass. Query `token=probe-xyz` and header `X-Probe: header-probe-abc` are absent (line 23); the unmatched probe `/typed-probe-xyz/abc` is logged as (unmatched) (line 24); the probe body value is absent (line 29).
- Criterion 4 (error responses logged once with their status): pass. 404 (line 24), 403 (line 25), 401 (line 26), 400 (line 29), 303 (line 27), one line each.
- Criterion 5 (client abandons the request, one line): not exercised end to end; `review http` cannot abort a request. Checked by the test "logs a client that aborts mid-request exactly once", which passed (test-output.txt).
- Criterion 6 (refusals before the handler, matched path or (unmatched)): pass. Foreign-origin POST to /api/sign-out logged as /api/sign-out (line 25); malformed body to /api/sign-in logged as /api/sign-in (line 29); no session on /api/me logged as /api/me (line 26); no session on /orders logged as /orders (line 27).
- Criterion 7 (pino pinned, lock matches, PR names version and Node >=22, tests pass): not exercised in the app; checked by reading the files. Unverified: the PR says Node >=22 compatibility was not verified.

## Counts

Requests that passed: 9. Requests that failed: 0. Not exercised end to end: criteria 5 and 7 (see above).
