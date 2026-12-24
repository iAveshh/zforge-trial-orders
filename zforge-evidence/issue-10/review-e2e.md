# End to end: issue-10 (PR 20)

The app ran at http://127.0.0.1:3000 (started by zforge; log in `zforge-work/e2e/app.log`). Its database was empty, so the review seeded three customers (beta, Alpha, gamma), two products, three draft orders and their lines through `review http POST` (bodies in `zforge-work/review/data/`).

Seeded orders: #1 beta, one cheap line (10.00 + 20% tax); #2 Alpha, two dear lines (50.00 each, 5% tax); #3 gamma, three cheap lines.

| # | Criterion | What was sent | Result |
|---|---|---|---|
| 1 | Total column equals the order page Total | GET /orders; GET /orders/1, /2, /3 | pass: list 19.50, 112.50, 43.50 = pages 19.50, 112.50, 43.50 |
| 2 | sort=customer ascending, case-insensitive | GET /orders?sort=customer | pass: Alpha, beta, gamma |
| 3 | sort=total highest first | GET /orders?sort=total | pass: #2 112.50, #3 43.50, #1 19.50 |
| 4 | sort=date newest first | GET /orders?sort=date | pass: #3, #2, #1 |
| 5 | no sort: newest first | GET /orders | pass: #3, #2, #1 |
| 6 | sort empty or unknown: 200, newest first | GET /orders?sort=, GET /orders?sort=unknown | pass: both 200, #3, #2, #1 |
| 7 | header links | GET /orders HTML; screenshot `review-e2e-1.png` (GET /orders?sort=total) | pass: three links in the HTML and visible in the screenshot |
| 8 | API unchanged | GET /api/orders | pass by shape: eight summary fields, no lines or totals, newest first; handler not in the diff |
| 9 | equal sort values: newest first | not exercised live (no ties in the seed data) | checked by test/sort.test.ts, passed |

Not sent: the repeated-parameter case `sort=total&sort=customer` (the command refuses `&`); it is covered by the unit test and the integration test, both passed.

Screenshots: `review-e2e-1.png`.
