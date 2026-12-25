# End to end: issue-88 (order list city column)

App: http://127.0.0.1:3000 (started by zforge; `/health` ready). Used: api (`review http`), browser (`review screenshot`).

Test data added to the throwaway review database through `review http POST`:
- customer 2 "Review City Test", city `Bergen <Nord> & Co`
- order 1 for customer 2; order 2 for customer 1 ("Review customer", city Portmouth, seeded)

## Criteria

1. Header order on `/orders` (admin, GET /orders): `Order | Customer | City | Status | Created | Delivery | Total`. City header sits after Customer. **Pass.**
2. Each row's City cell matches its customer's stored city (admin list): order 1 shows `Bergen &lt;Nord&gt; &amp; Co`, order 2 shows `Portmouth`. **Pass.**
3. Column for each role:
   - admin: header and both rows (GET /orders, admin cookie). **Pass.**
   - staff: header present; sorted list shows both rows with their cities (GET /orders?sort=customer, staff cookie). **Pass.**
   - customer (customer 1): header present; only order 2 is listed, with `Portmouth`, the city of its own customer record. Order 1 (another customer) does not appear (GET /orders, customer cookie). **Pass.**
4. Escaping: the admin list contains `Bergen &lt;Nord&gt; &amp; Co` as text, not markup (GET /orders, admin cookie). **Pass.**
5. Unchanged outputs:
   - `GET /api/orders` returns the two orders with the same fields as the code before this change (no city field added). **Pass.**
   - `GET /api/orders.csv` header is `order,customer,status,created,delivery,total`; values `2,Review customer,draft,2026-12-25,,7.50` and `1,Review City Test,draft,2026-12-25,,7.50`. **Pass.**
   - `GET /api/orders/1` returns 404 `not_found`. The routes file has no `GET /api/orders/:id` route, both before and after this change (unchanged code), so there is no before/after difference. Noted, not a defect of this change. **Pass** (unchanged).
6. Sort links: `GET /orders?sort=customer` (staff) lists "Review City Test" before "Review customer", the case-insensitive customer order. The sort code is unchanged (`src/orders/sort.ts` only gained a generic type parameter). **Pass.**
7. Build and tests: from the trusted `test-result.json` (`bash scripts/test.sh && npm run build`, exit 0) and `test-output.txt` (1299 tests passed, including the 4 in `test/orders-list-city.test.ts`). Not an app check. **Pass** (from the trusted run).

## Screenshot

`zforge-work/e2e/review-e2e-1.png` (`/orders`, browser, no session): it shows the Sign in page, not the order list, because the browser has no session cookie. It is not evidence for any criterion; the criteria above use the API with the session cookies.

## Counts

Passed: 6 app checks (criteria 1 to 6) plus criterion 7 from the trusted run. Failed: 0.
