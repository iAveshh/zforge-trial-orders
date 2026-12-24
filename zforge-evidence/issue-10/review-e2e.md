# End to end review, issue-10 (PR 20)

The app ran at http://127.0.0.1:3000 (zforge started it; the start log is zforge-work/e2e/app.log). The database was empty, so I seeded three customers (beta, Alpha, gamma), two products and three draft orders (#1 beta 19.50, #2 Alpha 112.50, #3 gamma 43.50) through the app's own API with `review http`, then checked each criterion with `review http` and `review screenshot`.

| Criterion | Request(s) | Result | Evidence |
|---|---|---|---|
| 1. Total column equals the order page total | GET /orders; GET /orders/1, /orders/2, /orders/3 | pass | list 19.50 / 112.50 / 43.50 equals the Total on each order page |
| 2. sort=customer, A to Z, case-insensitive | GET /orders?sort=customer | pass | Alpha, beta, gamma (200) |
| 3. sort=total, highest first | GET /orders?sort=total | pass | #2 112.50, #3 43.50, #1 19.50 (200) |
| 4. sort=date, newest first | GET /orders?sort=date | pass | #3, #2, #1 (200) |
| 5. no sort, newest first | GET /orders | pass | #3, #2, #1, same as /api/orders |
| 6. sort= and sort=unknown, 200, newest first | GET /orders?sort=, GET /orders?sort=unknown | pass | both 200, #3, #2, #1 |
| 7. Column titles link to the sort URLs | GET /orders (HTML); screenshot | pass | three header links in the HTML; review-e2e-1.png shows them |
| 8. GET /api/orders unchanged | GET /api/orders | pass | 200, 8 fields per order, newest first, no totals; route and store function not in the diff. No pre-change bytes recorded. |
| 9. Equal sort values, newest first | none live | pass by unit test | seeded data has no ties; test/sort.test.ts tie cases passed in test-output.txt |

Screenshot: review-e2e-1.png (/orders?sort=total).

Decisions d-1 and d-2 are answered in ai-review-decisions.json; the live list shows the total for every order and no mark on the sorted column, as the answers say.

Criterion 9 was not exercised live; the seeded data has no equal sort values.

Totals: 8 passed live, 0 failed.
