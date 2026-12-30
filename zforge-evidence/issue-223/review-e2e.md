# End to end check, issue-223

The app ran at the ready address. Requests were sent with the admin session from the app log. Screenshots were taken without a session, so they show the sign-in page and are not evidence.

| Check | Request | Result |
|---|---|---|
| AC1: a place is stored and answered | POST /api/products, place `A-03-2` | pass: 201, place `A-03-2` |
| AC2: no place stores the empty text | POST /api/products, no place | pass: 201, place `""` |
| AC3: list answers the place of each product | GET /api/products | pass: each product has `place` |
| AC4: order by place, then code (API) | GET /api/products | pass: RV-A (A-03-2), RV-B (A-10), RV-N (none) |
| AC4: order by place, then code (page) | GET /products | pass: same row order; Place column after Name |
| AC5: unplaced products last | GET /api/products | pass: RV-N with no place is last |
| AC6: 21 characters refused | POST /api/products, 21-character place | pass: 400 invalid_input; the product is not in the next list |
| Load: 20 identical creates with a place at once | review burst | pass: 1 × 201, 19 × 409 code_taken; one row; ready URL 41 ms before, 68 ms during |

Screenshot `review-e2e-1.png` and `review-e2e-2.png`: sign-in page only (no session in the screenshot command), not counted.
