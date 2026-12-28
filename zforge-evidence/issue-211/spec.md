# Download the returns report as CSV (issue-211, #211)

## Problem

The returns report goes to the supplier each month. Today someone copies it from the page by hand. That takes time and can introduce mistakes.

## Goals

- The returns report page has a "Download as CSV" link.
- The link saves a file named `returns-report.csv`.
- The file has the same products, order and figures as the page.
- The file opens and quotes text the same way as the orders export.
- People who may not see the report cannot download it.

## Non-goals

- The stock report.
- Any change to the report's figures, order or columns on the page.
- Date ranges, filters or choosing a month.
- Sending the file to the supplier.
- Any change to the orders export.

## Design

The report page gets one link, above the table. It reads "Download as CSV". The link is there even when the report has no rows.

The file has a header line `code,name,unopened,damaged,refunds`, then one line per product. With no returns it holds the header only. The report covers all returns so far, as the page does.

Files to change:

- `src/reports/csv.ts` (new): a `returnsCsv(rows)` function built like `ordersCsv` in `src/orders/csv.ts`. It uses the `csv-stringify` library already installed, with the same options: `header: true`, fixed `columns`, `record_delimiter: 'windows'` and `quoted_match: /[\r\n]/`. `refunds` is written with `formatCents`, as on the page.
- `src/reports/routes.ts`: add `GET /api/reports/returns.csv`. It reads `returnsReport(pool)`, the same source as the page, and keeps its order. It answers with `text`, content type `text/csv; charset=utf-8` and filename `returns-report.csv`. Add the link to `returnsReportPage`, styled as a button like the orders download.
- `docs/api.md`: describe the new address and say that it is for admin and staff only.
- Tests (new or extended in `test/`): the file's header, rows, order, amounts, quoting, line ends, empty report, download name, link, and refusals. Test line-break quoting directly against `returnsCsv`.

Access: the new address is not marked as allowed for customers, exactly like the report page. So a customer account gets 403 `not_allowed`. A request without a session gets 401 `sign_in_required`. Admin and staff can download. No database change and no new dependency.

## Alternatives

- Put the file at `/reports/returns.csv`, next to the page. Rejected: the orders export lives under `/api/`, and the ticket asks for the same way of making it.
- Move the shared CSV options into one helper for both exports. Rejected: it changes the orders export for little gain.
- Build the file in the browser from the page's table. Rejected: the app sends no script, and the orders export is made on the server.

## Acceptance criteria

1. The returns report page has a link with the text "Download as CSV".
2. Following the link downloads a file named `returns-report.csv`.
3. The first line of the file is `code,name,unopened,damaged,refunds`.
4. The file has one line for each product on the page, in the page's order, with the page's figures.
5. Refund amounts are written as on the page, for example `12.50`.
6. Every line ends with CR LF, as in the orders export.
7. A name with a comma, quote or line break is quoted as the orders export quotes it.
8. With no returns, the file holds only the header line.
9. A customer account is refused the file with 403 `not_allowed`.
10. A request without a session is refused the file with 401 `sign_in_required`.
11. Admin and staff accounts can download the file.

## Risks and rollback

- A product name starting with `=`, `+`, `-` or `@` may be run as a formula by a spreadsheet. The orders export leaves such text unchanged, and this file does the same. The supplier receives the file, so staff should keep product names free of such starts.
- The file has no byte order mark, like the orders export. Some spreadsheet programs may then show accented letters wrongly.
- The file holds refund totals. Access is limited as for the page.
- Rollback: revert the pull request. Nothing is stored, so no data needs repair.

## Assumptions

- "Those who may see the report" means signed-in admin and staff accounts, as today.
- The file has the five columns of the page and no totals line.

## Open questions

None.
