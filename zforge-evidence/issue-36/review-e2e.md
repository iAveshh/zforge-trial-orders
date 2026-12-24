# End to end review, issue-36 (PR 62)

The app ran at http://127.0.0.1:3000 (the `aiReview.e2e.ready` address). Checks went through `review http` (api) and `review screenshot` (browser). The database was empty at the start, so the review created a product (REV-1, 12.50), a price list (Review AI list), and a customer (Review Customer, id 1) through the app's own routes.

| # | Criterion | Check | Result | Evidence |
|---|---|---|---|---|
| 1 | 1 | GET /price-lists: 200 text/html, list links and add form | pass | review-e2e-1.png |
| 2 | 2 | POST /price-lists new name: 303 to /price-lists | pass | location header |
| 2 | 2 | POST /price-lists ' review AI LIST ': 409 "Another price list already has the name." and nothing added | pass | /api/price-lists |
| 3 | 3 | GET /price-lists/1: table shows normal 12.50 and list 5.90 side by side | pass | review-e2e-2.png |
| 4 | 4 | POST /price-lists/1/prices 5.90: 303 to /price-lists/1, stored 590 | pass | /api/price-lists |
| 4 | 4 | POST price 5.901: 400 money message, nothing changed | pass | /api/price-lists |
| 4 | 4 | POST price 100000.01: 400 money message, nothing changed | pass | /api/price-lists |
| 4 | 4 | POST unknown product 999999: 404, nothing changed | pass | /api/price-lists |
| 5 | 5 | GET /price-lists/999999: 404 | pass | response body |
| 6 | 6 | GET /customers/1 before a choice: "No price list" selected, list option present | pass | response body |
| 6 | 6 | POST /customers/1/price-list priceListId=1: 303, page shows the list selected | pass | review-e2e-3.png |
| 6 | 6 | POST priceListId= (empty): 303, list cleared | pass | /api/customers/1 |
| 6 | 6 | POST without the field: 400 (finding f-1, now fixed) | pass | response body |
| 6 | 6 | POST /customers/999999/price-list: 404 | pass | response body |
| 7 | 7 | "Price lists" link in the navigation of every page checked | pass | HTML of 4 pages |
| 8 | 8 | GET /api/price-lists and POST /api/customers/1/price-list answer 200; GET /customers has no price list column | pass | responses |

AC 9 (`bash scripts/test.sh` and `npm run build`) was not exercised end to end. Its result comes from the trusted run in `zforge-evidence/issue-36/test-output.txt` (350 tests passed, build exit 0), and it was not re-run here.

Totals: 16 checks passed, 0 failed.
