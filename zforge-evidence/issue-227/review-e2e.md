# End to end check: products in name order

The app ran at the ready address. I signed in with the admin session from the app log and checked each criterion with `review http`. The browser screenshot is not signed in, so it shows the sign-in page only.

Test data added to the throwaway review database: products Y-5, A-2, BOLT-M6, ZZ-9, SAME-A and SAME-B, a price list 1 and a draft order 1.

| Criterion | Request | Result | Evidence |
|---|---|---|---|
| 1 | GET /products | pass | Y-5 Aardvark clip, A-2 alpha nut, BOLT-M6 Alpha washer, ZZ-9 zeta bolt, in name order |
| 2 | GET /api/products | pass | Same order as the page |
| 3 | GET /api/products with q=a, and GET /products?q=a | pass | Search keeps name order (code order would start with A-2) |
| 4 | GET /api/products | pass | SAME-A listed before SAME-B. Case-only ties are checked by test. |
| 5 | GET /orders/1, GET /price-lists/1, GET /reports/stock | pass | Picker, price list and stock report all in code order |
| 6 | GET /api/products | pass | Same ten fields. Exact keys are checked by test. |

Screenshot: review-e2e-1.png (the sign-in page, not signed in). It is not used as evidence for any criterion.

Result: 7 checks passed, 0 failed.
