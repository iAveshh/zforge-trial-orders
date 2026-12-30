# End to end checks, issue-227

The app ran at http://127.0.0.1:3000. The review database is thrown away. I added four test products and one draft order for the review customer in it to see the order live.

| # | Check | Result | Evidence |
|---|-------|--------|----------|
| 1 | GET /products (staff admin session) lists products by name, case ignored | pass | Aardvark clip, alpha nut, Alpha washer, zeta bolt. review-e2e-2.png |
| 2 | GET /api/products returns the same order as the page | pass | Same four products in the same order |
| 3 | Search q=o keeps name order on the API and the page | pass | Alpha washer, then zeta bolt, on both |
| 4 | Equal names or names differing only in case order by code | pass by test | test/products-search.test.ts, "orders products whose names differ only in case, or are equal, by code" |
| 5 | Order picker, price lists and reports keep code order | pass in part | GET /orders/1 picker and GET /reports/stock both show code order. The price list page was not reached: review http could not create a price list (answered "Name is required"). It is checked by code reading only. |
| 6 | API fields unchanged | pass by test | test/products-search.test.ts, "gives one product the same fields as before" |

Screenshots: review-e2e-1.png (empty product list, before the test products were added) and review-e2e-2.png (the products page with the test products).
