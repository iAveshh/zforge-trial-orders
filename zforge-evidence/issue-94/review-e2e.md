# End to end review, issue-94 (order list customer search)

App: http://127.0.0.1:3000, checked with `review http` (api) using the review session cookies from the app log. The app's review database had one customer and no orders when first checked, so I created six customers and seven draft orders through `POST /api/customers` and `POST /api/orders` (the review database is thrown away). Two probes were sent before the data existed (`/orders` returned no rows); they are not counted below.

No screenshot was taken: `review screenshot` sends no session cookie, so it would only show the sign-in page. The search field and sort links were checked from the HTML the app returns.

| # | Criterion | Request | Result | Evidence |
|---|-----------|---------|--------|----------|
| 1 | `customer=mill` shows only matching customers | admin `GET /orders?customer=mill` | pass: rows #2 Ann Mill and #1 Miller & Sons only | HTML response |
| 2 | Case does not matter | admin `GET /orders?customer=MILL` | pass: same two rows | HTML response |
| 3 | Field above list does the same search and keeps the text | every list response above | pass: `<input name="customer" value="...">` holds the trimmed text (`mill`, `MILL`, `a_b`, `100%`, `Miller`, `review`, `&quot;&lt;&lt;script&gt;`) | HTML responses |
| 4 | Empty or spaces-only search shows the full list | admin `GET /orders?customer=%20%20` | pass: all seven orders, value `""` | HTML response |
| 5 | `%` and `_` match literally | admin `GET /orders?customer=a_b`; `GET /orders?customer=100%25` | pass: `a_b Ltd` only (not `axb Ltd`); `100% Pure` only | HTML responses |
| 6 | Sort links keep the search | rendered links for `mill`, `Miller`, `review` | pass: `sort=customer|date|total` with `&amp;customer=...` appended. A request that combines `sort` and `customer` cannot be sent (the `&` is refused); the combined case is covered by the suite test "keeps the search when the list is sorted", which passed | HTML responses; test-output.txt |
| 7 | Customer account sees only its own matching orders | customer `GET /orders?customer=Miller` and `GET /orders?customer=review` | pass: no rows for `Miller`; only #7 Review customer for `review`; field shows the searched text | HTML responses |
| 8 | Repeated `customer` uses the first value | not sendable (needs `&`) | not exercised over HTTP; the code reads `getAll('customer')[0]` (search.ts:3) and the suite test "uses the first customer value when the parameter is repeated" passed | test-output.txt (1430 passed) |
| 9 | `/api/orders` and CSV unchanged | admin `GET /api/orders?customer=mill`; `GET /api/orders.csv?customer=mill` | pass: all seven orders in JSON; all seven CSV rows | JSON and CSV responses |

Also checked: `customer=%22%3C%3Cscript%3E` (a quote and `<`) gives an empty list with the field value escaped (`&quot;&lt;&lt;script&gt;`), status 200.

Counts: 10 requests passed, 0 failed. Criterion 8 is covered by the suite only; criterion 6's combined case is covered by the suite only.
