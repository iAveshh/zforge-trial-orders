# Review: export orders as CSV (issue-6)

Method: manual review of the branch diff against `main` (src/app.ts, src/http/router.ts, src/orders/csv.ts, src/orders/routes.ts, src/orders/store.ts, src/orders/pages.ts, docs/api.md, test/orders-csv.test.ts, test/orders.test.ts), read against `spec.md`.

Skill runs: `/code-review` was denied (the run is in "don't ask" permission mode; the forked review's Bash calls were refused), so no `/code-review` output exists. `/security-review` was denied by the same permission mode (Skill permission refused). `/simplify` was not denied: it launched and returned instructions for four parallel agents and fixes, but those agents were not run. The four angles below were checked inline by the reviewer, and no fix was applied. No denied skill was retried or worked around.

## Spec compliance

- AC1 (200, text/csv, attachment `orders.csv`): met. `src/app.ts` sends `text` replies with the content type and `content-disposition`; test "is sent as an attachment named orders.csv".
- AC2 (header and CRLF on every row): met. `csvLine` ends every row with `\r\n`; test "has the header, CRLF line endings and six fields on every row".
- AC3 (every order, newest first, no lines): met. `listOrderExport` uses `listOrders` (same SQL and order); tests "has one row per order, newest first, with the totals" and "has one row per order, in the order of the orders list".
- AC4 (dates `YYYY-MM-DD`, null delivery empty): met. Test "writes the created date, the status and the delivery date".
- AC5 (total from `orderTotals` / 100, two decimals): met. Test "writes each total with shipping, and the invoice total for an invoiced order".
- AC6 (no invoice still filled; no lines gives 7.50): met. Tests "has one row per order, newest first, with the totals" (draft, 750) and "writes each total with shipping..." (7.50).
- AC7 (invoiced order equals invoice total): met. Same test as AC5, against `invoice.json.totalCents`.
- AC8 (RFC 4180 quoting, `=` unchanged): met. Tests in `csv` and "quotes a customer name with a comma, quotes and a line break, and reads it back"; "writes a customer name that starts with = unchanged".
- AC9 (empty database gives header only): met. Test "answers only the header for an empty database".
- AC10 (orders page link): met. Test "links the CSV export from the orders list" in test/orders.test.ts.
- AC11 (docs): met. Test "documents the CSV export in the Orders section".
- AC12 (tests and build): met. Test output and test-result.json (exit 0).

## Simplification pass (manual, four angles)

- Reuse: `csv.ts` builds the date with `toISOString().slice(0, 10)`, the same expression as the `day` helper in `pages.ts` (a local const). Moving `day` to `src/shared/text.ts` would remove the duplication. Not changed: the duplicate is one line, and the spec names this form for both files. Finding left open as a nit.
- Simplification: no redundant state, no dead code, no deep nesting in the diff. `csvLine` and `csvField` are each used. No change.
- Efficiency: `listOrderExport` runs two queries (the order summaries and all lines) and groups lines in memory, as the spec requires. Not paged, which is recorded as a risk in the spec. No change.
- Altitude: the text reply kind is added once in `send`, beside the existing kinds, and the existing `json` and `page` replies are untouched. No special-case patch. No change.

No code was changed in this pass, so nothing was committed for it.

## Findings

1. Nit, open: the duplicated date expression between `src/orders/csv.ts` and the `day` helper in `src/orders/pages.ts` (see Reuse). Left as is.
2. Nit, resolved as no change: the test "formats an order with no lines as 7.50" calls `formatCents(750)` directly; the export path is covered by the row and total tests, so coverage is adequate.
3. Nit, resolved as no change: `x-content-type-options: nosniff` is added to text replies. It is not in the spec and is a safe default for a downloaded file.
4. Known limit, open for the human reviewer: spreadsheet formula injection. Text such as a leading `=` is written unchanged, as AC8 and the revision require.
5. Known limit, open for the human reviewer: the total for unbilled orders (draft, cancelled, or no lines at 7.50) can be read as billable. The spec records this under Risks.

No correctness defects were found. Each requirement has a test. Error paths follow the existing handling (no new error code). No unrelated changes in the source diff.

## Verdict

Ready for human review. Findings 4 and 5 are left open for the reviewer.
