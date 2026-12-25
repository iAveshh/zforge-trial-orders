# End to end review, issue-94 (PR 125)

The app at http://127.0.0.1:3000 was running. Its database was empty when the review started, so test customers and orders were created through the app's own API as the admin review account (customers 2 to 6, orders 1 to 5 and an order 6 for customer 1). Requests were sent with `review http` (api) and `review screenshot` (browser).

Results per criterion (pass or fail):

- AC1, `GET /orders?customer=mill` as admin: pass. Only Ann Mill (#2) and Miller & Sons (#1) listed.
- AC2, `GET /orders?customer=MILL` as admin: pass. Same two rows.
- AC3, search field: pass. Every list response has the GET form with the field holding the searched text (value="mill", "MILL", "a_b", "100%"); quote, `<` and `&` are escaped (`/orders?customer=%22%3C%26%3Cscript%3E`).
- AC4, `GET /orders?customer=%20%20` as admin: pass. All five orders listed.
- AC5, `GET /orders?customer=a_b`: pass. Only a_b Ltd (#3); axb Ltd (#4) excluded. `GET /orders?customer=100%25`: pass. Only 100% Pure (#5).
- AC6, sort links: pass for the links. Each sort link carries `&customer=...` (for example `/orders?sort=total&amp;customer=mill`). A request combining sort and search cannot be sent (the CLI refuses `&`); the ordering is by code reading of routes.ts (sortOrders runs on the filtered rows) and the trusted test run.
- AC7, customer account (customer 1): pass. `/orders?customer=mill` returned no rows; `/orders?customer=Review` returned only its own order #6.
- AC8, repeated `customer` value: not sent over HTTP (the CLI refuses `&`). Checked by code (search.ts `getAll('customer')[0]`) and by the trusted test run, which passed.
- AC9, `GET /api/orders?customer=mill` and `GET /api/orders.csv?customer=mill` as admin: pass. All six orders returned in both.
- Browser: `review-e2e-1.png` is the sign-in page, because the screenshot command sends no session cookie. It is not used as evidence; the checks above use the HTML responses.

Counts: 10 passed, 0 failed (the screenshot is not counted).
