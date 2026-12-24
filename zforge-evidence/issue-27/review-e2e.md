# End to end review: issue-27 (PR 57)

The app is running at http://127.0.0.1:3000 (`aiReview.e2e.use`: api, browser). The returns change adds no HTTP route or page (spec non-goal), so the acceptance criteria were checked against the code, the test results in `zforge-evidence/issue-27/test-output.txt` and `test-result.json`, and the database and rules tests. The app requests below confirm the running app and the absence of a returns API.

## App requests

- `GET /health` returned HTTP 200 with `{"status":"ok","database":"ok","invoiceService":"ok"}`. Pass.
- `GET /api/returns` returned HTTP 404 `not_found`. Pass (no returns API yet, as the spec's non-goals say).
- Browser `GET /` screenshot `review-e2e-1.png` shows the Overview page with its links and counts. Pass.

## Acceptance criteria

- AC1 migration creates `returns` (state check) and `return_lines` (FKs): pass (`db/migrations/005_returns.sql`; returns-migration tests, 23514 and 23503).
- AC2 quantity zero refused by the database: pass (CHECK quantity > 0; test passed).
- AC3 status shipped: pass (rules test).
- AC4 30-day window inclusive: pass (rules test).
- AC5 before shipped_at and no shipment refused: pass (rules test).
- AC6 quantity whole and above zero: pass (rules test).
- AC7 returned plus requested vs ordered: pass (rules test).
- AC8 same line named twice counted once: pass (rules test).
- AC9 line of another order refused: pass (rules test).
- AC10 refund formula with tax rounding: pass (refund test, 400 and 399).
- AC11 333 at 2000 gives 400 and 399: pass (refund test).
- AC12 refunds of a line add up, including a return that names the line twice: FAIL. The series test has no return that names the line twice (finding f-1).
- AC13 same refund for unopened and damaged: pass by code (no state input); the test is weak (finding f-2).
- AC14 no shipping in the refund: pass (refund test, 909).
- AC15 suite and build pass: pass (`test-result.json` exit 0; 226 tests).
