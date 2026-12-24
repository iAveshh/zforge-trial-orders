# End to end check: issue-27 (round 2)

The app was running at http://127.0.0.1:3000 (`aiReview.e2e.ready` is `/health`, and the app log shows "Order desk on http://127.0.0.1:3000").

## Requests and screenshot sent to the app

- PASS: `GET /health` returned 200 with `{"status":"ok","database":"ok","invoiceService":"ok"}`.
- PASS: `GET /api/orders` returned 200 with `{"orders":[]}`.
- PASS: screenshot of `/` saved as `review-e2e-1.png`; the Overview page renders with its links and counts.

## Acceptance criteria 1 to 15

The change adds no HTTP route, page or API (the spec's non-goals), so the app cannot show these criteria directly. Each one was checked against the trusted test output (`zforge-evidence/issue-27/test-output.txt`: 227 tests passed, build exit 0), the migration and the source files, as described in `findings.json` `criteria`. No criterion was left unverified.

- 1 to 2: migration `db/migrations/005_returns.sql` and the migration tests: pass.
- 3 to 9: rules in `src/returns/rules.ts` and `test/returns-rules.test.ts`: pass.
- 10 to 14: refund in `src/returns/refund.ts` and its tests: pass.
- 15: `bash scripts/test.sh` and `npm run build` exit 0 (`test-result.json`): pass.

Checks on the app counted above: 3 passed, 0 failed.
