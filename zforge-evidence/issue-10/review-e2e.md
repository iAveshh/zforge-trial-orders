# End to end review, issue-10 (round 2)

App: http://127.0.0.1:3000 (running, use: api, browser). The database was empty at the start, so the review seeded it through the API: product REV-P1 (1000 cents, 20% tax); customers beta (id 1), Alpha (id 2), gamma (id 3); orders #1 (beta, qty 2), #2 (Alpha, qty 3), #3 (gamma, qty 1). Each order was created in that order, so the newest first order is gamma, Alpha, beta.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | GET /orders Total for #1, #2, #3 equals the order page Total | pass | 31.50, 43.50, 19.50 on the list and on /orders/1, /orders/2, /orders/3 |
| 2 | GET /orders?sort=customer | pass | Alpha, beta, gamma (200) |
| 3 | GET /orders?sort=total | pass | #2 43.50, #1 31.50, #3 19.50 (200) |
| 4 | GET /orders?sort=date | pass | #3, #2, #1 (200) |
| 5 | GET /orders (no sort) | pass | #3, #2, #1, the same order as /api/orders |
| 6 | GET /orders?sort= and GET /orders?sort=unknown | pass | both 200, #3, #2, #1 |
| 7 | Column title links | pass | HTML links for Customer, Created and Total; review-e2e-1.png |
| 8 | GET /api/orders | pass | 8 summary fields per order, newest first; route unchanged in the diff. Compared by shape, not bytes, as no pre-change response exists |
| 9 | Equal sort values newest first | not exercised live | seeded data has no ties; covered by test/sort.test.ts (passed) |

Note: with this seed, sort=customer and sort=total give the same live order (Alpha, beta, gamma), so the live check does not tell the two keys apart; the unit tests do.

Screenshot: review-e2e-1.png (/orders?sort=total): the Total column shows 43.50, 31.50, 19.50 and the three header links.

Counts: 8 passed, 0 failed (criteria 1 to 8 checked live; criterion 9 by unit test).
