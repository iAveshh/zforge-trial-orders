# End to end review, issue-107 (PR 117)

App checked at http://127.0.0.1:3000 with `review http` (api) and `review screenshot` (browser). Signed in as the review admin account from the app log. Review customers 2 to 5 were created through `POST /api/customers` (201) on the throwaway review database.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | GET /customers header order | pass | header cells Name, Short, Email, Address |
| 2 | Short cell equals shortCode(name) | pass | Harbour Hardware HH, Hot Hub HH, '!!!' empty, '<i>Ann</i> & "Co"' IAIC, Review customer RC |
| 3 | 'Harbour Hardware' shows HH | pass | row /customers/2, td.short = HH |
| 4 | Same code for two customers | pass | Harbour Hardware (id 2) and Hot Hub (id 3) both HH |
| 5 | No letters or digits: empty cell, page renders | pass | '!!!' (id 4), GET /customers 200, empty td.short |
| 6 | Markup escaped in Short cell, code only capitals and digits | pass | Name cell shows &lt;i&gt;Ann&lt;/i&gt; &amp; &quot;Co&quot;; Short cell IAIC; no raw markup |
| 7 | Other cells and add-customer form unchanged | pass | Name, Email, Address cells and add form render; diff has no removed lines in the page or tests |
| 8 | GET /api/customers unchanged | pass | 200, no short key in any customer |
| 9 | Test and build pass | pass | test-result.json exitCode 0 (trusted run); not an app check |

Screenshot: `review-e2e-1.png` (`/customers`). It shows the sign-in page, not the customers page, because the browser step is not signed in. The page content was checked through the signed-in HTML from `review http` above, so the screenshot adds no evidence for criterion 1 to 8.

App start: the app was running, so no app-start finding was raised.
