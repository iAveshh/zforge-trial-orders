# End to end: orders CSV export (issue-6, PR 14)

The app ran at http://127.0.0.1:3000 (`aiReview.e2e.use`: api, browser). The database was empty at first, so the review created test data through the API: customer 1 ("Smith, "Ltd"<newline>Dept"), product 1 (REV-1, 1000 cents, 20% tax), orders 1 (draft, no lines), 2 (placed, 2 x REV-1) and 3 (placed, invoiced as INV-2026-00001). The data stays in the review app's database.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | `GET /api/orders.csv` | pass | HTTP 200, `text/csv; charset=utf-8`, `attachment; filename="orders.csv"` |
| 2 | Header line and CRLF endings | pass | Header is exact; CRLF from `csvLine`; test "has the header, CRLF line endings and six fields on every row" passed (CR not visible in the API output) |
| 3 | One row per order, newest first, no lines | pass | Rows 3, 2, 1 match `GET /api/orders` order |
| 4 | Dates `YYYY-MM-DD`, empty delivery is empty | pass | `2026-12-24`, `2026-12-29`; draft row `,,7.50` |
| 5 | Total with two decimals, equal to `orderTotals` / 100 | pass | Order 2 and 3: `31.50` (2750 net + 400 tax = 3150) |
| 6 | Unbilled order has a filled total; no lines gives 7.50 | pass | Order 2 (not invoiced) `31.50`; draft order 1 `7.50` |
| 7 | Invoiced order total equals invoice total | pass | INV-2026-00001 `totalCents` 3150; order 3 exports `31.50` |
| 8 | Quoting of commas, quotes, line breaks | pass | Name exported as `"Smith, ""Ltd""` + line break + `Dept"`; the leading `=` case is covered by the test, not by the live app |
| 9 | Empty database returns the header only | pass | First live request, before any order existed: header line only |
| 10 | Orders page links `/api/orders.csv` | pass | `GET /orders` contains `<a href="/api/orders.csv">Download CSV</a>`; screenshot `review-e2e-1.png` |
| 11 | `docs/api.md` lists the endpoint under Orders | not exercised in the app | Checked by the test "documents the CSV export in the Orders section" (passed) and the diff |
| 12 | Tests pass and build succeeds | not exercised in the app | `test-result.json` exit 0 for `bash scripts/test.sh && npm run build` |

Screenshots: `zforge-work/e2e/review-e2e-1.png` (the orders page, with the "Download CSV" link and the three orders).

Criteria 11 and 12 are checked from the trusted test results and the diff, not from the running app.
