# End to end checks

The download works as the spec asks. Ten criteria passed on the running app. Criterion 6 is shown by a passing test instead.

Test data: two products, one shipped order and two returns. One product name has a comma and quotes, the other a line break.

1. Pass. The report page shows the link "Download as CSV" above the table (`GET /reports/returns`, 200).
2. Pass. The link's address answers with an attachment named `returns-report.csv` (`GET /api/reports/returns.csv`, 200).
3. Pass. The first line is `code,name,unopened,damaged,refunds`.
4. Pass. Page and file show the same two products, in the same order, with the same figures.
5. Pass. Refunds read `15.98` and `12.50` on the page and in the file.
6. Not judged live: the review command does not show the CR character. The test "writes the rows in the order given, with amounts as on the page and CR LF ends (AC5, AC6)" checks it and passed.
7. Pass. The names with a comma, quotes and a line break were quoted, with inner quotes doubled.
8. Pass. Before any return existed, the file held only the header line.
9. Pass. The customer account got 403 `not_allowed`.
10. Pass. A request without a session got 401 `sign_in_required`.
11. Pass. The admin and staff accounts each got 200 and the same file.

Load: 50 downloads at once all answered 200, the slowest in 143 ms. The database held only two returns.

Not checked: how the signed-in page looks. The screenshot command cannot sign in, so no screenshot was taken this round. The link was checked in the page's HTML.
