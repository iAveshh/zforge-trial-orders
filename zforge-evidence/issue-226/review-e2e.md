# End to end check: issue-226 (PR 233)

The app ran at http://127.0.0.1:3000 and was signed in with the review accounts from its log. Requests went through `review http`, `review burst` and `review screenshot`.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | POST /api/products without cold, with cold true, with cold false | pass | 201 each; cold false, true, false |
| 2 | POST /api/products with cold null and with cold "yes" | pass | 400 invalid_input each, nothing added |
| 3 | GET /api/products | pass | 200; every product has cold |
| 4 | POST /api/products/scan with the cold product's barcode | pass | 200, cold true |
| 5 | GET /products (signed-in HTML) | pass | "Review cold Cold", "Review both Cold Low stock"; "Review plain" and "Review false" have no mark |
| 6 | Test: test/product-cold-migration.test.ts | pass | test-output.txt lists it as passed |
| 7 | Hand scanners outside this repository | not checked | No request, test or code can show it |

Notes:
- `review-e2e-1.png` is a screenshot of /products, but the browser has no session, so it shows the sign-in page. It is not evidence for criterion 5; the signed-in HTML above is.
- Burst (under load): 20 concurrent POST /api/products with one new code gave 1 × 201 and 19 × 409, no 5xx. The ready URL was 27 ms before and 58 ms at its slowest during the burst.
