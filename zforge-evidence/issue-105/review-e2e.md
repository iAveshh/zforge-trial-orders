# End to end: issue-105 (only admins cancel a placed order)

The app at http://127.0.0.1:3000 was up (the health check was not needed). The database was empty, so the review made its own fixtures through the API as the review admin: product REV-1, customer 1, orders 1 to 7. Cookies came from zforge-work/e2e/app.log (review-only accounts). Every check below was sent with `node .zforge/zforge.mjs review http` or `review screenshot`.

| # | Check | Result | Evidence |
|---|-------|--------|----------|
| 1 | Staff API cancel of placed order 4: 403 not_allowed; order stays placed | pass | review http POST /api/orders/4/cancel (staff) 403; GET /api/orders shows 4 placed |
| 2 | Staff form cancel of placed order 4: refused, same error; stays placed | pass | review http POST /orders/4/cancel (staff) 403, data-code="not_allowed"; order 4 placed |
| 3 | Staff order page of placed order 4: no Cancel order button | pass | review http GET /orders/4 (staff): no form action /orders/4/cancel |
| 4 | Staff order page of draft order 1: Cancel order button; form cancel works | pass | GET /orders/1 (staff) shows the form; POST /orders/1/cancel 303; order 1 cancelled |
| 5 | Staff API cancel of draft order 2: 200, cancelled | pass | review http POST /api/orders/2/cancel (staff) 200 "cancelled" |
| 6 | Admin cancel of draft order 3 and placed order 5: 200, cancelled | pass | POST /api/orders/3/cancel 200; POST /api/orders/5/cancel 200; both cancelled in GET /api/orders |
| 7 | Admin order page of placed order 5: Cancel order button | pass | review http GET /orders/5 (admin): form action /orders/5/cancel, button "Cancel order" |
| 8 | Customer cancel of placed order 4: 403 not_allowed | pass | review http POST /api/orders/4/cancel (customer) 403 not_allowed |
| 9 | Admin cancel of invoiced order 6: 409 invoiced | pass | invoice INV-2026-00001 on order 6; POST /api/orders/6/cancel (admin) 409 invoiced; order 6 placed |
| 10 | Staff cancel of shipped order 7: 409 wrong_status | pass | order 7 shipped; POST /api/orders/7/cancel (staff) 409 wrong_status |
| 11 | Staff cancel of invoiced placed order 6: 403 not_allowed, stays placed | pass | POST /api/orders/6/cancel (staff) 403 not_allowed; order 6 placed |

Criterion 12 (automated tests and build) is not an app check; it is covered by the trusted test-result.json and test-output.txt, which show exit 0.

Browser: `review screenshot /orders/3` saved zforge-work/e2e/review-e2e-1.png. The browser has no session, so the image shows the sign-in page and proves nothing about the cancel rule; the checks above rest on the HTTP responses.

Totals: 11 passed, 0 failed.
