# End to end review: issue-6 (PR 14)

App checked at http://127.0.0.1:3000 (ready check `/health`, started by zforge). Requests were sent with `node .zforge/zforge.mjs review http` and `review screenshot`.

Test data: the app's database was empty when I started. I created, through the API, customer 1 (name `Smith, "Ltd"` plus a line break and `Dept`), product 1 (REV-1, price 1000, tax 2000), order 1 (draft, no lines), order 2 (one line of product 1, placed, then invoiced as INV-2026-00001), customer 2 (name `=SUM(A1)`) and order 3 (draft, no lines, for customer 2). This is the sandbox database zforge started for review.

## Criteria exercised against the app

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | GET /api/orders.csv: 200, text/csv, attachment `orders.csv` | pass | review http (headers) |
| 2 | Header line and CRLF row endings | pass | review http body; unit test "has the header, CRLF line endings..." |
| 3 | One row per order, newest first, no line rows | pass | review http: rows 2 then 1 |
| 4 | Dates `YYYY-MM-DD`; empty delivery is empty, not `null` | pass | review http: `2026-12-29`, and `,,` for the draft |
| 5 | Total `NNN.NN` = orderTotals / 100 | pass | review http: order 2 `19.50` (1950 cents) |
| 6 | Order with no invoice has a filled total; no lines gives `7.50` | pass | review http: order 1 (draft, no invoice) `7.50` |
| 7 | Invoiced order total equals invoice total | pass | invoice 1 total 1950; export `19.50` |
| 8 | Quoting of comma, quote and line break; other fields unchanged, including a leading `=` | pass | review http: `"Smith, ""Ltd""` with the line break inside the quotes; `3,=SUM(A1),draft,...` unchanged |
| 9 | Empty database returns only the header | pass | review http before any data was created |
| 10 | Orders page links to /api/orders.csv | pass | review http GET /orders; review-e2e-1.png |

## Checked without the app

| # | Check | Result | Evidence |
|---|---|---|---|
| 11 | docs/api.md lists the export under Orders | pass | docs/api.md:49, inside Orders (line 45) and before Invoices (line 61) |
| 12 | `bash scripts/test.sh` and `npm run build` pass | pass | zforge-evidence/issue-6/test-result.json (exit 0); test-output.txt (120 of 120) |

Not exercised: opening the file in a spreadsheet program (so whether a spreadsheet evaluates `=SUM(A1)` as a formula is not checked here; see the formula decision).

Screenshots: zforge-work/e2e/review-e2e-1.png (orders page with the Download CSV link).

The app's log (zforge-work/e2e/app.log) shows the two services started and no errors.
