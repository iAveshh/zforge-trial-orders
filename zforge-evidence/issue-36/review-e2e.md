# End to end review, issue-36 (PR 62)

App: http://127.0.0.1:3000 (ready, started by zforge). Used: api and browser.

Seed data was created through the API in the app database for these checks: product REV-1 (12.50), price list "Review trade list" (id 1), customer "Review customer" (id 1). The price list "Review form list" (id 2) was added through the form.

## Per criterion

- AC 1, pass: GET /price-lists returns 200 text/html, lists both lists as links to /price-lists/<id>, and has the add form (screenshot review-e2e-1.png).
- AC 2, pass: POST /price-lists with a new name gives 303 to /price-lists. A name differing only by case and spaces gives 409 with "Another price list already has the name.", and the list count stays at 2.
- AC 3, pass: GET /price-lists/1 shows REV-1 with normal price 12.50 and list price 5.90 side by side (screenshot review-e2e-2.png). The dash for a product with no list price is covered by the trusted test run, not by a separate request here.
- AC 4, pass: price 5.90 gives 303 and a stored 590. Refused: 5.901, 100000.01 and abc each give 400 with the money message, and the stored prices do not change. Product 999999 gives 404 and changes nothing.
- AC 5, pass: /price-lists/999999 gives 404 and /price-lists/abc gives 404.
- AC 6, pass: the customer page form lists both lists and "No price list" is selected for a customer with none. Choosing list 1 gives 303 and the page shows it selected. The empty choice clears the list. abc gives 400. Unknown customer 999999 gives 404. Screenshot review-e2e-3.png was saved; the page was checked from its HTML.
- AC 7, pass: the "Price lists" nav link is on every page checked.
- AC 8, pass: /api/price-lists and POST /api/customers/1/price-list answer as before, and /customers has no price list column.
- AC 9, pass (trusted run, not repeated here): zforge-evidence/issue-36/test-output.txt and test-result.json show bash scripts/test.sh and npm run build with exit 0.

## Observed, not an acceptance criterion

- A customer price-list form post with no priceListId field clears the customer's list (request with body "other=1" gave 303 and priceListId null). Raised as finding f-1 (low).

## Result

21 checks passed, 0 failed.
