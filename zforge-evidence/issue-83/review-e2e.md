# End to end check: issue-83 (pull request 85)

App: http://127.0.0.1:3000 (ready). Used: api, browser.

Note: two probe price lists ("Review Probe One", id 1; "Review Probe Two", id 2) were created on the review app with POST /api/price-lists to exercise the one- and two-list cases. They remain there; no delete was used.

## Criterion by criterion

1. Sentence between heading and table: PASS. With two lists, GET /price-lists returned `<h1>Price lists</h1>` then `<p>2 price lists</p>` then the table. Evidence: HTTP response (review http GET /price-lists, 200).
2. Exactly one list reads "1 price list": PASS. With one list, GET /price-lists returned `<p>1 price list</p>` and a one-row table. Evidence: HTTP response (200).
3. Zero lists read "0 price lists" and show the empty message: PASS. Before the probes, GET /price-lists returned `<p>0 price lists</p>` and `<p>There are no price lists yet.</p>`, with no table. Evidence: HTTP response (200).
4. Count equals table rows and GET /api/price-lists: PASS. With two lists: sentence "2 price lists", two `<tr>` rows, API priceLists length 2. Evidence: HTTP responses (GET /price-lists, GET /api/price-lists).
5. Escaped through the html template: not exercised end to end; checked by reading src/price-lists/pages.ts:53 and src/web/html.ts:12.
6. No other page, route or docs change: not exercised end to end; checked from zforge-work/changed-files.txt.

Browser: review-e2e-1.png (GET /price-lists) shows the sign-in page. The browser command has no session, so it did not show the rendered page. The layout was not checked in a browser; the criteria above were checked through the HTTP responses.

Counts: 4 criteria passed end to end (1 to 4); 0 failed.
