# End to end checks: issue-83 (round 4)

The app was running at http://127.0.0.1:3000 (`aiReview.e2e.ready` answered). Requests went through `node .zforge/zforge.mjs review http` with the admin review session from the start log, sent as a header and not written to any file.

## Criterion by criterion

- Criterion 1 (sentence between heading and table): pass. Requests: GET /price-lists with two lists returned `<h1>Price lists</h1>`, `<p>2 price lists</p>`, then the table with 2 rows. GET /api/price-lists returned 2 lists.
- Criterion 2 (one list reads "1 price list"): pass. Request: GET /price-lists with one list (id 1) returned `<p>1 price list</p>` followed by the table.
- Criterion 3 (zero lists reads "0 price lists", empty message, no table): pass. Request: GET /price-lists before any list was added returned `<p>0 price lists</p>`, `<p>There are no price lists yet.</p>` and no `<table>`.
- Criterion 4 (count equals rows and API length): pass. Requests: GET /price-lists with two lists showed "2 price lists"; GET /api/price-lists returned 2 lists; the table has 2 body rows.
- Criterion 5 (escaped through the template): checked in code only (src/price-lists/pages.ts:53, src/web/html.ts:12). The count is an integer, so no request was needed.
- Criterion 6 (no other page, route or docs change): checked from changed-files.txt and diff.patch, which list only the two files; the API response shape is unchanged.

## Setup side effect

To reach the one-list and two-list states, I created two lists in the review app's database through POST /api/price-lists: "Review List One" (id 1) and "Review List Two" (id 2). They remain in the review database.

## Browser screenshot (not counted)

`review screenshot /price-lists 1` saved `zforge-work/e2e/review-e2e-1.png`. It shows the sign-in page, because the browser had no session. It is not evidence of the page and is not counted as a pass or a failure. The API checks above cover the same page.

## Counts

- passed: 4 (criteria 1, 2, 3, 4 by live requests)
- failed: 0
