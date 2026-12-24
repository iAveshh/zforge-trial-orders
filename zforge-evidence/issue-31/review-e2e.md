# End to end: issue-31 (PR 70)

App checked at http://127.0.0.1:3000 (health 200, database and invoice service ok). Requests were sent with `node .zforge/zforge.mjs review http` and `review screenshot`. Form posts were sent as `application/x-www-form-urlencoded` (the browser encoding). `--form` was not used: it sends multipart, which the app's form reader does not parse (the first attempt gave a 400 "Condition must be unopened or damaged" for that reason, not a defect of the change).

Test data created in the review sandbox: product REV-1, customer "Review Customer", order 1 (shipped, invoice INV-2026-00001 paid), order 2 (draft).

| # | Check | Criterion | Result | Evidence |
|---|---|---|---|---|
| 1 | GET /orders/1 shows Returns, state select, input line_1 | 1 | pass | review-e2e-1.png |
| 2 | POST /orders/1/returns state=unopened line_1=1 gives 303; list shows 2026-12-24, unopened, REV-1: 1, 15.00 | 2 | pass | review-e2e-2.png |
| 3 | POST /returns/1/refund with invoice open gives 409 not_paid | 5 | pass | page text |
| 4 | Invoice paid; POST /returns/1/refund gives 303 | 3 | pass | API pay response |
| 5 | Second POST /returns/1/refund gives 409 already_refunded | 5 | pass | page text |
| 6 | Refunded return shows a refund time and no Pay back button; return 2 still has the button | 3 | pass | review-e2e-3.png |
| 7 | line_1=-1 gives 409 return_not_allowed | 9 | pass | page text |
| 8 | line_1=1.5 gives 400 invalid_input | 4, 9 | pass | page text |
| 9 | line_1=abc gives 400 invalid_input | 4, 9 | pass | page text |
| 10 | line_1=5 (2 left) gives 409 return_not_allowed with the reason | 4 | pass | page text |
| 11 | line_1=0 as the only line gives 409 "must list at least one order line" (left out) | 9 | pass | page text |
| 12 | line_1 empty as the only line gives the same | 9 | pass | page text |
| 13 | line_1=00 gives 409 return_not_allowed (not left out) | 9 | fail (low, finding f-1) | page text |
| 14 | POST damaged line_1=1 gives 303; stock stays 18 | 8 | pass | GET /api/products |
| 15 | POST with Origin https://evil.example gives 403 foreign_origin | security | pass | page text |
| 16 | Stock 17 after shipping, 18 after the unopened page return | 8 | pass | GET /api/products |
| 17 | GET /orders/2 (draft) has no Returns section | 6 | pass | page HTML |
| 18 | GET /api/orders/1/returns keeps its shape; refused attempts saved nothing (2 returns) | 4, 7 | pass | API response |

Not run end to end: refund_declined and refund_failed (criterion 5). The running app's stand-in provider always succeeds, so these two refusals cannot be forced there. They are checked by test/returns-web-refund-refusals.test.ts, which passed in the trusted test run (zforge-evidence/issue-31/test-output.txt). Foreign Origin on the refund route and on routes without an Origin header are covered by test/returns-web.test.ts, which also passed.

Passed: 17. Failed: 1 (check 13, finding f-1, low).
