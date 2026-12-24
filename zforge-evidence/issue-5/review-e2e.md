# End to end review: issue-5

App at http://127.0.0.1:3000 was up (the run's review facts say it started). Test data was created through the app API: REV-A (stock 2, reorder 2), REV-B (stock 9, reorder 2), REV-C (stock 0, reorder 0). Requests were sent with `review http` and screenshots with `review screenshot`.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | GET /products: REV-A row shows 'Low stock' | pass | review-e2e-1.png |
| 2 | GET /products: REV-B row has no marker | pass | review-e2e-1.png |
| 3 | GET /products: REV-C (reorder 0, stock 0) has no marker | pass | review-e2e-1.png |
| 4 | GET /: 'Low stock' value is 1, matching the API rule and the one marked row | pass | review-e2e-2.png |
| 5 | Live change not possible (no product update route). Covered by the passing test 'follows changes in stock and reorder level without other steps' and by per-request reads in the code | pass (by test) | test-output.txt |
| 6 | GET /api/products keys are unchanged, with no low-stock field | pass | GET /api/products response |
| 7 | Tests and build: exit 0 | pass (by trusted run) | test-result.json, test-output.txt |

The overview's 'Low stock' entry links to the unfiltered /products page. The spec leaves a filtered link as a follow-up; this is raised as a decision.
