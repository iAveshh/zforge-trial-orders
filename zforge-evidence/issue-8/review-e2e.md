# End to end review: issue-8 (PR 17)

The app ran at http://127.0.0.1:3000 (zforge started it). The review created a customer (id 1), a product `REV-1` (id 1) and a draft order (id 1) through the API, then checked each criterion. All checks passed.

## Criterion by criterion

1. **Quantity 0 through the API is refused (400, invalid_input, nothing saved).** Pass. `POST /api/orders/1/lines` `{"productId":1,"quantity":0}` returned 400 `{"error":{"code":"invalid_input","message":"Quantity must be at least 1"}}`. The order page afterwards showed no 0 line.
2. **Quantity -5 through the API is refused (400, invalid_input, nothing saved).** Pass. Same response shape with quantity -5. No -5 line on the order page.
3. **Quantity 0 or -5 through the order form is refused with a page that states the problem.** Pass. `POST /orders/1/lines` (urlencoded) with quantity 0 and with -5 each returned 400 and an HTML page titled "That did not work" with the paragraph "Quantity must be at least 1". No line was saved.
4. **Quantity 1 through the API adds the line (201).** Pass. Returned 201 with one line, quantity 1, productId 1.
5. **Quantity 1 through the order form adds the line and redirects to the order page.** Pass. `POST /orders/1/lines` returned 303 with location `/orders/1`. The order page lists the line. Evidence: `review-e2e-1.png`.
6. **Quantities above 100,000, fractions, text and missing values are still refused.** Pass. API responses: 100001 gives 400 "Quantity is too large (at most 100000)"; 1.5, "2" and a missing quantity each give 400 "Quantity must be a whole number".

## Notes

- The order page (after the API and form checks) lists exactly two lines, both quantity 1 (one from each path). No refused quantity was saved.
- The error page for criterion 3 is a response to a POST, so it was checked from the response body, not a screenshot. The screenshot tool only captures GET pages.
- The review wrote test data (customer 1, product REV-1, order 1) into the running app's database.
