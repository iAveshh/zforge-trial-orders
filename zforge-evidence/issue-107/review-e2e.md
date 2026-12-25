# End to end review: issue-107 (PR 117)

App checked: http://127.0.0.1:3000 (ready, started by zforge). Requests sent with `node .zforge/zforge.mjs review http`, signed in with the staff review account from the app log. Test data created through `POST /api/customers` on the throwaway review database: Harbour Hardware (id 2), '!!!' (id 3), '<i>Ann</i> & "Co"' (id 4), Hot Hub (id 5).

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | GET /customers: header cells in order Name, Short, Email, Address | pass | HTTP 200; `<th>` order as required |
| 2 | Each Short cell equals shortCode(name) | pass | HH, HH, IAIC, RC, empty for the five rows shown |
| 3 | Harbour Hardware shows HH | pass | row /customers/2: `<td class="short">HH</td>` |
| 4 | Same code for two customers | pass | Harbour Hardware and Hot Hub both HH |
| 5 | No letters or digits: empty cell, page renders | pass | HTTP 200; `/customers/3` Short cell empty |
| 6 | Markup in the name is escaped; Short holds capitals only | pass | Name cell `&lt;i&gt;Ann&lt;/i&gt; &amp; &quot;Co&quot;`; Short cell `IAIC` |
| 7 | Other cells and the add-customer form unchanged | pass | Name, Email, Address cells and add-customer form in the page HTML; existing assertions pass in the trusted test run. The price-list form was not fetched here; it is covered by the existing tests. |
| 8 | GET /api/customers unchanged | pass | HTTP 200; no `short` key in any customer |
| 9 | Test and build pass | not an e2e check | trusted `test-result.json` exit 0 (84 files, 1309 tests); build exit 0 |

Browser: `review-e2e-1.png` was saved with `review screenshot /customers 1`. It shows the sign-in page, because the screenshot command sends no session cookie. It is not evidence for the table; the table was checked over the API above.

Counts: 8 criteria passed end to end, 0 failed.
