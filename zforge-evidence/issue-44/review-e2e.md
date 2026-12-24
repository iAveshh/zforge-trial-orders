# End to end check, issue-44 (PR 72)

App: http://127.0.0.1:3000, started by zforge (`aiReview.e2e`). Requests sent with `review http` and `review screenshot`. Test data created for the check: product E2E-A (id 1), warehouse North (id 2), stock set to Main 30 and North 5, North restored to 16 at the end.

| # | Criterion | Requests and result | Result |
|---|-----------|---------------------|--------|
| 1 | Overview lists warehouses | GET /warehouses: 200, h1 Warehouses, Main row | pass |
| 2 | Add form adds a row | POST /warehouses name=North: 303 to /warehouses; /api/warehouses lists North | pass |
| 3 | Name in another case refused | POST name=main: 409, "A warehouse with this name already exists" | pass |
| 4 | Blank name refused | POST name=blank: 400, "Name is required" (blank city covered by test suite) | pass |
| 5 | Warehouse page lists its products | GET /warehouses/1: h1 Main, E2E-A qty 30; GET /warehouses/2: E2E-A qty 5 | pass |
| 6 | Unknown or malformed id is 404 | /warehouses/999999, /0, /abc, /01, /99999999999: all 404 | pass |
| 7 | Move form or note | /warehouses/1 shows form with productId, toWarehouseId, quantity; note shown when nothing movable (earlier state) | pass |
| 8 | Valid move redirects and changes counts | POST /warehouses/1/transfers qty 10: 303 to /warehouses/1; stock Main 20, North 15 | pass |
| 9 | Refused moves change nothing | qty 31: 409 not enough stock; same warehouse: 400; destination over 1000000: 400; unknown destination: 404; counts unchanged | pass |
| 10 | Nav link after Products | present in responses of /warehouses, /warehouses/1, 404 page, error pages | pass |
| 11 | GET changes no rows | counts and warehouse list unchanged across GET requests | pass |
| 12 | Names shown as text | product "<b>Apple</b>" shown escaped; screenshot review-e2e-2.png | pass |
| 13 | API unchanged | GET /api/warehouses shape as before; POST /api/transfers 201 with expected body | pass |

Screenshots: `review-e2e-1.png` (overview, /warehouses), `review-e2e-2.png` (/warehouses/1 with the move form and escaped names).

Not exercised in the browser: the stock report and products pages were not fetched; their nav link is covered by the shared layout and by the test suite.
