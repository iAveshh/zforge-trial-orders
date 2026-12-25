# End to end: issue-95 (PR 126)

The app ran at http://127.0.0.1:3000 (`/health` answered 200, database and invoice service ok). The database was empty at the start, so I created review data through the API (2 customers, 1 product, 7 orders, 1 review account for customer 2). The data exists only in the throwaway review database.

## Criterion by criterion

1. **Pass.** `GET /orders` as the admin (Cookie from the app log) returns one `<p>` line after the link paragraph, before `<div class="table">`: `2 draft, 3 placed, 1 shipped, 1 cancelled`. Empty list before the data: `0 draft, 0 placed, 0 shipped, 0 cancelled`.
2. **Pass.** Admin: 2/3/1/1 matches the 7 orders listed. Customer 1: 2/1/1/0 matches its 4 orders. Customer 2 has no cookie I could read (the harness hides the `Set-Cookie` value), so its line was checked by the trusted test only.
3. **Pass.** Admin `GET /orders?sort=customer`, `?sort=date` and `?sort=total` each show `2 draft, 3 placed, 1 shipped, 1 cancelled`, with the rows in the requested order.
4. **Pass.** With no orders, admin and customer both show `0 draft, 0 placed, 0 shipped, 0 cancelled`. Customer 1's line shows `0 cancelled`.
5. **Pass.** Admin: 2+3+1+1 = 7 orders. Customer 1: 2+1+1+0 = 4 orders.
6. **Pass for customer 1.** Customer 1 sees only its own 4 orders and its own line, not the admin's totals. Customer 2: trusted test only (see criterion 2).
7. Not an end to end check. Covered by the trusted test output (`test/orders-status-counts.test.ts`, 10 tests passed).

## Evidence files

- `review-e2e-1.png`: a browser screenshot of `/orders`. The browser has no session, so it shows the sign-in page. It does not show the order list and does not check the layout of the line.

## Not exercised

- The layout of the line in a browser (the browser is not signed in).
- Customer 2's line over HTTP (its session cookie is hidden by the harness).
