# End to end checks: issue-226 (round 4)

The app ran at http://127.0.0.1:3000. Requests were sent as the review admin account. The review database is thrown away.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | POST /api/products, with and without `cold` | Pass | Without `cold`: 201, `cold` false. With `cold` true: 201, `cold` true. |
| 2 | POST /api/products, `cold` null and `cold` "yes" | Pass | Both 400 `invalid_input`, "Cold must be true or false". |
| 3 | GET /api/products | Pass | 200; every product carries `cold`. |
| 4 | POST /api/products/scan, barcode of a cold product | Pass | 200 with `cold` true. |
| 5 | GET /products (HTML) | Pass | "Review cold Cold", "Review both Cold Low stock"; "Review plain" has no mark. |
| 6 | Existing products after the migration are not cold | Pass (test) | test/product-cold-migration.test.ts passed in zforge's run. The review database starts empty, so the live app cannot show old rows. |
| 7 | Pickers read "Cold" on their hand scanners | Not checked | The scanners are outside this repository. No request can show it. |

Load: a burst of 20 concurrent adds of the same code gave 1 x 201 and 19 x 409, with no 5xx. The ready URL stayed under 90 ms.

Screenshot `review-e2e-1.png` shows the sign-in page, not the products page, because the screenshot command sends no session. It is not used as evidence. Criterion 5 rests on the live HTML above.

Counts: 6 passed (criteria 1 to 6), 0 failed. Criterion 7 is unverified and is not counted as passed.
