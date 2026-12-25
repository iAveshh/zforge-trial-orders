# End to end checks: issue-95 (PR 126)

App: http://127.0.0.1:3000 (ready at /health). Checked with `review http` (api) and `review screenshot` (browser).

Test data: the review database started empty. I added, through the API as the admin session, one product, customer 2 with its account, and five orders (#1 placed, #2 shipped, #3 cancelled, #4 draft for customer 1; #5 draft for customer 2). This is data in the throwaway review database only.

## Criterion by criterion

1. Counts line above the table, after the link paragraph: pass. GET /orders (admin) shows the link paragraph, the status filter paragraph, `<p>2 draft, 1 placed, 1 shipped, 1 cancelled</p>`, then `<div class="table">`. Placement against the spec's Design wording is raised as decision d-1.
2. Counts equal the viewer's orders per status: pass. Admin 2/1/1/1 over 5 rows; staff 2/1/1/1 over 5 rows; customer 1 1/1/1/1 over 4 rows. Customer 2 is not reachable over HTTP (its session cookie is hidden), so its line is covered by the trusted test.
3. Same line for sort=customer, sort=date, sort=total: pass (admin, all three return 2/1/1/1).
4. Zero counts and the empty list: pass. Empty database: admin, staff and customer each show `0 draft, 0 placed, 0 shipped, 0 cancelled`. A partial zero is covered by the passing trusted test.
5. Sum equals visible orders: pass. Admin 5 = 5 rows; customer 1 4 = 4 rows.
6. A customer's line counts only its own orders: pass. Customer 1 shows 1/1/1/1 over 4 rows, without order #5 that belongs to customer 2 (admin shows 2 draft).
7. New test file and existing tests: pass by the trusted run (`zforge-evidence/issue-95/test-output.txt`, exit 0).

## Browser check

`review screenshot /orders 1` saved `zforge-work/e2e/review-e2e-1.png`. It shows the sign-in page, because the browser holds no session and the review commands cannot pass a cookie to it. The signed-in order list was therefore checked over HTTP only (above). This screenshot is not counted as a criterion check.

## Not checked

- Customer 2's own line over HTTP (session cookie hidden by the harness); covered by the trusted test.
- Rendered look of the line in a signed-in browser.
