# End to end checks

Run against the app with the made-up admin, staff and customer sessions. Orders: 1, 5, 6 and 7 drafts, 2 placed, 3 shipped, 4 cancelled.

1. Pass. The draft page showed a Remove button on each line (staff). Pressing it (form post, admin) answered 303 to the order page, which showed only the other line.
2. Pass. No Remove button on the pages of orders 2, 3 and 4 (admin), nor on draft order 1 as the customer sees it.
3. Pass. The API removal on order 5 answered 200 with the order and the other line unchanged. The page totals of order 1 followed the remaining line (27.50 net, 31.50 total).
4. Pass. The API and the form both answered 409 `not_draft` on orders 2, 3 and 4; all lines stayed.
5. Pass. A line of another order answered 404 from the API and the form; an unknown line answered 404 from the API. Both orders kept their lines.
6. Pass. An unknown order answered 404 `not_found`.
7. Pass. Ten requests with a missing or bad `lineId` (seven API, three form) all answered 400; nothing was removed.
8. Pass. The customer got 403 `not_allowed` from the API and the form; nothing was removed.
9. Pass. Removing the last line left a draft with no lines; placing it answered 409 `no_lines`.
10. Not an app check. `docs/api.md` was read and `test/docs.test.ts` passed.

Under load: 40 removals of the same line at once gave one 200 and 39 404. 60 mixed removals, adds and placings of one draft gave one 200, one 201 and 58 409, with no 5xx. The placing won, so every removal in that burst was refused. The placed order kept all its lines.

Screenshot: `review-e2e-1.png` shows only the sign-in page, because the screenshot command has no session. The order page was checked through its HTML, so its look in a browser was not checked.
