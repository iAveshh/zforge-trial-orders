# End to end review: issue-89 (PR 121)

The app ran at http://127.0.0.1:3000. Requests went through `review http` (api) with a signed-in session from the app log (admin, and the customer account). The app's database had no orders when the review began, so the review created seed data through the API on that throwaway database: product REV-1, customers 2 (Harbour Hardware) and 1 (existing review customer), and orders #1 draft, #2 and #3 placed, #4 shipped, #5 cancelled, #6 draft for customer 1.

`review screenshot` (browser) was run for `/orders?status=placed`; it had no session and shows the sign-in page (`review-e2e-1.png`), so it proves nothing about the list. The page checks below are from the HTTP responses.

## Criterion by criterion

1. Status filter shows only that status. **Pass.** GET /orders?status=placed → #3, #2; draft → #1; shipped → #4; cancelled → #5 (api, 200 each).
2. Links above the list (All, Draft, Placed, Shipped, Cancelled). **Pass.** The status row is present on every filtered and unfiltered page; the active status is plain text; All is plain text on the unfiltered page (see decision d-all-link-plain-when-unfiltered).
3. No status shows every order. **Pass.** GET /orders lists #5 to #1 (before #6 was added).
4. Unknown status shows every order. **Pass.** GET /orders?status=unknown lists #5 to #1. A repeated status cannot be sent (it needs `&`); covered by unit and trusted tests.
5. Status and sort combine; sort links keep status. **Not exercised end to end (unverified).** The combined request `/orders?status=placed&sort=total` needs `&`, which the review command refuses. The sort links on the filtered page were checked and carry `status=placed` (api response for GET /orders?status=placed). The ordering is covered by the trusted test only.
6. Customer sees only its own filtered orders, no New order. **Pass.** The customer account GET /orders?status=draft lists only #6 (its own), not #1 (customer 2's), and has no "New order".
7. API and CSV unchanged with or without status. **Pass.** GET /api/orders?status=placed returns the same six orders as GET /api/orders. GET /api/orders.csv?status=placed and GET /api/orders.csv are identical.

Counts: 11 passed (4 status checks, unfiltered list, unknown status, customer view, API with status, CSV with status, CSV without status), 0 failed, 1 criterion not exercised end to end (5).
