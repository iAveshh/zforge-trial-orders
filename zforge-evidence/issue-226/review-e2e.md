# End to end review: issue-226 (PR 233)

The app ran at http://127.0.0.1:3000 and was checked with the admin session from the app log. No request was sent to any other address.

| Check | Request | Result | Evidence |
|---|---|---|---|
| AC1 optional cold, default not cold | POST /api/products (with and without cold) | Pass | 201; plain product cold false, cold true product cold true |
| AC2 refuse wrong cold value | POST /api/products with cold null and "yes" | Pass | 400 invalid_input, "Cold must be true or false" |
| AC3 list returns cold | GET /api/products | Pass | 200; every product has cold |
| AC4 scan returns cold | POST /api/products/scan | Pass | 200; cold true for barcode 4006381333931 |
| AC5 Cold mark on products page | GET /products (HTML) | Pass | "Review tofu Cold Low stock", "Review barcode cold Cold", "Review plain item" with no mark |
| Under load: unique code write | burst of 20 POST /api/products | Pass | 1 x 201, 19 x 409, no 5xx; ready URL slowest 56 ms during the burst |
| AC6 existing products not cold | Not exercised live; checked by test | Pass by test | test/product-cold-migration.test.ts, passed in test-output.txt |
| AC7 pickers read the word on hand scanners | Not exercised | Unverified | Scanners are outside this repository; a person must record the check |

Screenshot: review-e2e-1.png shows the sign-in page, because it was taken without a session. It is not used as proof; the AC5 result comes from the live HTML above.
