# End to end review: issue-103 (PR 118)

App: http://127.0.0.1:3000 (running; /health answered). Checked with `review http` and `review screenshot`, then the request lines in `zforge-work/e2e/app.log`.

## Acceptance criteria

- AC1 (one line per answered request, four fields): pass. Requests in app.log lines 22-29 each have method, path, status and integer ms.
- AC2 (GET /health writes no line): pass. GET /health returned 200; no /health line in app.log.
- AC3 (no query string, header, cookie or body value; unmatched text absent): pass. Sent `/api/me?token=query-secret` with `X-Probe: header-secret` and a Cookie; neither value appears in app.log. `/api/nothing-here-xyz` logged as `(unmatched)`.
- AC4 (error responses log once with their status): pass. 404 (line 24), 403 (line 25), 401 (line 26), 400 (line 27).
- AC5 (client abandons the request, one line): not exercised end to end; the review tools cannot abort a request. Checked by the passing test "logs a client that aborts mid-request exactly once" in `zforge-evidence/issue-103/test-output.txt`.
- AC6 (refusals before the handler log once with the matched path): pass. Foreign-origin POST /api/sign-out (403, line 25); refused body POST /api/sign-out (400, line 27); no-session GET /orders (303, line 28); no-session GET /api/me (401, line 26).
- AC7 (pino pinned exactly, lock matches, PR names version and Node support): pass by reading `package.json`, `package-lock.json` and `pr.md`; `test-result.json` exit code 0.

## Screenshots

- `review-e2e-1.png`: GET /orders with no session, redirected to the sign-in page (303 then 200).

## Requests sent

- GET /api/me (admin): 200
- GET /health: 200
- GET /api/me?token=query-secret (staff, with header probe): 200
- GET /api/nothing-here-xyz (staff): 404
- POST /api/sign-out, foreign Origin (staff): 403
- GET /api/me (no cookie): 401
- POST /api/sign-out, body not JSON (staff): 400
- GET /orders (screenshot, no cookie): 303 to /sign-in

Result: 8 passed, 0 failed (AC5 checked by test output only).
