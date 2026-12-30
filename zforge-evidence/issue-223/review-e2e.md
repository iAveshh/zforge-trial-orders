# End to end check, issue-223

The app ran at the ready address. Requests were sent with the admin session from the app log (review-only accounts). The browser was not used for a page check: the screenshot command sends no session, so it can only show the sign-in page. The products page was checked as HTML through `review http`.

| Criterion | Request | Result |
|---|---|---|
| AC1: a place is accepted and stored | POST /api/products, place `A-03-2` | pass: 201, place `A-03-2` |
| AC2: no place stores the empty text | POST /api/products, no place | pass: 201, place `""` |
| AC3: each product answers its place | GET /api/products | pass: every product has `place` |
| AC4: order by place, then code (API and page) | GET /api/products; GET /products | pass: `R223-ONE` (A-03-2), `R223-TEN` (A-10), `R223-BEE` (B-01), `R223-NONE` (none) in both; Place column after Name; add form has no place field |
| AC5: unplaced products last | GET /api/products | pass: `R223-NONE` is last |
| AC6: 21 characters refused, nothing added | POST /api/products, 21-character place | pass: 400 invalid_input; no such product in the next list |
| Load: 20 identical creates with a place at once | review burst | pass: 1 × 201, 19 × 409; ready URL 30 ms before, 59 ms during |

Screenshots `review-e2e-1.png` and `review-e2e-2.png` from earlier runs show the sign-in page only and are not counted here.
