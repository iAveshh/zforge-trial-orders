# End to end: issue-103 (round 5)

The app ran at http://127.0.0.1:3000 (`aiReview.e2e.ready` answered 200). Its log says that the review sign-ins failed ("No try-out sessions: sign in is not possible in this run"), so no signed-in request was sent. Session-dependent behaviour is covered by the trusted test results instead, as noted below.

## Checks, criterion by criterion

- AC2, `review http GET /health`: 200 with `{"status":"ok",...}`. No `/health` line in app.log (lines 23-28). PASS.
- AC1 and AC3, `review http GET /api/me?token=review-probe`: 401 `sign_in_required`. app.log line 23 logs `/api/me`, status 401, with no query string. PASS.
- AC1, AC3 and AC6, `review http GET /typed-probe-review/abc` with header `X-Probe`: 303 to /sign-in. app.log line 24 logs `(unmatched)`. The typed text and the header value are absent. PASS.
- AC4 and AC6, `review http POST /api/sign-out` with `Origin: https://other.example`: 403 `foreign_origin`. app.log line 25 logs `/api/sign-out`, status 403. PASS.
- AC4 and AC6, `review http POST /api/sign-in` with a malformed body: 400 `invalid_input`. app.log line 26 logs `/api/sign-in`, status 400. The body text is absent. PASS.
- AC6, `review http HEAD /health`: 303 to /sign-in. app.log line 27 logs method `HEAD`, path `(unmatched)`. PASS.
- AC1, `review screenshot /sign-in 1`: the sign-in page renders (`review-e2e-1.png`). app.log line 28 logs `/sign-in`, status 200. PASS.

## Not exercised live

- AC5 (client abandons the request): review http cannot abort a request. Covered by the passed test 'logs a client that aborts mid-request exactly once'.
- AC4 404 for an unmatched URL and AC6 session-less matched route: these need the 404 or session path, which requires a signed-in or no-session request that differs from the live probes above. Covered by the passed tests 'logs an error response once with its status' and 'logs a request without a session once with its matched path'.
- AC7 (Node >=22 compatibility of pino 10.4.0): not checkable here; see the criterion 7 evidence in findings.json.

Totals: 7 passed, 0 failed.
