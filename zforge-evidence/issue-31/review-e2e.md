# End to end review: issue-31 (PR 70), round 2

App at http://127.0.0.1:3000 (`aiReview.e2e.use`: api, browser). The app had no data when the review started, so I created a product, a customer, an order with one line (3 pieces), placed and shipped it through the API, then exercised the returns with the review commands.

| Criterion | Result | Evidence |
|---|---|---|
| 1. Return form on a shipped order | pass | review-e2e-2.png (select `state`, input `line_1`) |
| 2. Valid return recorded and listed | pass | POST /orders/1/returns line_1=1 -> 303; GET /api/orders/1/returns refundCents 1500; review-e2e-2.png |
| 3. Pay back button, refund time after success | pass | POST /returns/1/refund: 409 not_paid before payment, 303 after payment; review-e2e-3.png (refund time, no button); review-e2e-4.png (return 2 keeps Pay back) |
| 4. return_not_allowed and invalid_input show reason, save nothing | pass | line_1=5 -> 409 return_not_allowed; line_1=1.5 and abc -> 400 invalid_input; list still holds one return |
| 5. Refused refunds show reason, change nothing | pass | not_paid 409 and already_refunded 409 on the app; refund_declined and refund_failed only in test/returns-web-refund-refusals.test.ts (the app's provider cannot be made to refuse) |
| 6. No returns section for a non-shipped order | pass | GET /orders/2 (draft): no Returns heading, no return form |
| 7. API answers unchanged | pass | GET /api/orders/1/returns has the ReturnAnswer fields; test suite green (615 passed) |
| 8. Stock as the API does; damaged changes none | pass | REV-1 stock 18 after unopened page return; still 18 after damaged page return |
| 9. Empty or typed 0 left out; negative and non-whole refused; nothing saved | pass | line_1=00 left out (409 'at least one order line'); line_1=-1 -> 409 return_not_allowed; 1.5 and abc -> 400 invalid_input |

Previous finding f-1 (typed `00` not left out) is fixed: the same request that gave `return_not_allowed` in round 1 now leaves the line out.

Totals: 9 criteria passed, 0 failed.
