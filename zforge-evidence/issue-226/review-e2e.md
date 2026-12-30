# End to end: issue-226, PR 233

The app at http://127.0.0.1:3000 was running. I sent requests with the review-only admin session from the app log. The session value is not copied here.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | POST /api/products, cold left out, then cold true | pass | 201, cold false, then 201, cold true |
| 2 | POST /api/products, cold null, "yes", 1 | pass | each 400 invalid_input; list afterwards shows no refused product |
| 3 | GET /api/products | pass | cold on each product: false for REV-COLD-1, true for REV-COLD-2 |
| 4 | POST /api/products/scan | pass | 200, cold true for REV-COLD-2 |
| 5 | GET /products (HTML) | pass | "Review cold item Cold" only; the plain product has no mark |
| 6 | Migration test | not exercised live | passed by test/product-cold-migration.test.ts (see findings.json) |
| 7 | Hand scanners | not exercised | outside this repository; unverified |

Screenshot `review-e2e-1.png` shows the sign-in page, because the browser was not signed in. It does not show the products page, and it is not used as proof for criterion 5. The HTML response above is the proof.

Counts: 5 passed, 0 failed.
