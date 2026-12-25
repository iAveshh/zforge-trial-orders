# End to end review, issue-89

App: http://127.0.0.1:3000 (started by zforge; ready). Requests sent with `node .zforge/zforge.mjs review http` (api) and `review screenshot` (browser). Signed in with the admin and customer Cookie headers from the app log. Test data was created through the API on the review database: customer 1 (Review customer) with orders #1 draft, #2 placed, #3 shipped, #4 cancelled, #5 placed with 3 pieces; customer 2 with order #6 draft.

## Criteria

1. Status filters show only their rows: PASS. Admin: `/orders?status=placed` lists #5, #2; `draft` lists #1; `shipped` lists #3; `cancelled` lists #4.
2. Links above the list: PASS. `/orders` shows All (plain), Draft, Placed, Shipped, Cancelled as links. On a filtered page All is a link and the active status is plain text.
3. No status shows every order: PASS. `/orders` lists #5, #4, #3, #2, #1.
4. Unknown status shows every order: PASS. `/orders?status=unknown` lists #5 to #1. The repeated-status case could not be sent (the command refuses `&`); it is covered by the trusted test.
5. Status and sort combine: NOT EXERCISED. The request `/orders?status=placed&sort=total` needs `&`, which the review command refuses. The filtered page's sort links keep `status=placed` (PASS for that part). The combined request needs a person's check; the criterion is `unverified`.
6. Customer scope: PASS. Customer account: `/orders?status=placed` lists #5, #2 and no New order link. `/orders?status=draft` lists #1 only, not customer 2's #6.
7. API and CSV unchanged: PASS. `/api/orders` and `/api/orders?status=placed` return the same body (five orders). `/api/orders.csv` and `/api/orders.csv?status=placed` return the same CSV.

## Screenshots

- `review-e2e-1.png`: `/orders?status=placed` as the browser sees it. It shows the Sign in page, because the browser is not signed in. The list layout was therefore not checked visually; the HTML checks above cover the markup.

## Totals

Passed: 11 checks. Failed: 0. Not exercised: criterion 5 (combined request).
