# End to end review, issue-83 (PR 85)

App checked at http://127.0.0.1:3000 with the api use (`review http`). Requests were sent as the admin try-out account (cookie header). The browser use was attempted but its screenshot is not counted (see below).

## Criteria

- AC1, one count sentence between the heading and the table: PASS. Live with two lists, `GET /price-lists` returned `<h1>Price lists</h1><p>2 price lists</p><div class="table">`. Evidence: `review http GET /price-lists` (two lists).
- AC2, exactly one list reads "1 price list": PASS. Live with one list (id 1), `GET /price-lists` returned `<p>1 price list</p>` and a table with one row. Evidence: `review http GET /price-lists` (one list).
- AC3, zero lists read "0 price lists" and show "There are no price lists yet." with no table: PASS. Live with zero lists, `GET /price-lists` returned `<p>0 price lists</p><p>There are no price lists yet.</p>` and no `<table>`. `GET /api/price-lists` returned `{"priceLists":[]}`. Evidence: `review http GET /price-lists` (zero lists) and `GET /api/price-lists`.
- AC4, the count equals the table rows and the API list length: PASS. With two lists: sentence `2 price lists`, two `<tr>` rows in `<tbody>`, `GET /api/price-lists` returned two entries (ids 1 and 3). Evidence: `review http GET /api/price-lists` and the page response.
- AC5, escaping through the html template: checked by reading the code (`src/price-lists/pages.ts:53`, `src/web/html.ts:12`), not by a request. Not counted as an end to end check.
- AC6, no other page, route or doc changes: checked against `zforge-work/changed-files.txt` and the diff. Not counted as an end to end check.

## Browser

`review screenshot /price-lists 1` saved `zforge-work/e2e/review-e2e-1.png`. It shows the sign-in page, because the browser is not signed in and the command sends no cookie. The screenshot does not show the price lists page, so it is not counted as a check. The page was checked over HTTP instead.

## Test data

Two lists were added to the review app during this run ("Review-One" and "Review-Two"). Their ids are 1 and 3.

## Totals

4 criteria checked end to end, 4 passed, 0 failed.
