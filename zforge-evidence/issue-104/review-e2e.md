# End to end: issue-104 (csv-stringify for the orders export)

App: http://127.0.0.1:3000 (started by zforge; log in zforge-work/e2e/app.log). Used: api. No screenshot was taken: no criterion is about a page.

Requests sent through `node .zforge/zforge.mjs review http`:

- GET /api/orders.csv as admin: HTTP 200, `content-type: text/csv; charset=utf-8`, `content-disposition: attachment; filename="orders.csv"`, body is the header row `order,customer,status,created,delivery,total` only. Pass.
- GET /api/orders.csv as customer: HTTP 200, same headers, header row only. Pass.
- GET /api/orders as admin: HTTP 200, `{"orders":[]}`. Pass (used to show the database holds no orders).

Criterion by criterion:

- Criterion 1 (csv-stringify writes the export): checked in the source, not by request. `src/orders/csv.ts:1` imports `csv-stringify/sync`; a grep for `csvField` and `csvLine` outside node_modules and the evidence folders finds none. Not counted in the counts.
- Criterion 2 (byte-identical body): not checked live. The throwaway database has no order rows, and the ticket's customer names with leading or trailing spaces cannot be created through the API (names are trimmed). The byte comparison is in the trusted test run (`test/orders-csv.test.ts`, `golden bytes`; 18 tests passed, see test-output.txt). Header-only export checked live above (pass).
- Criterion 3 (headers): pass, live for admin and customer (above).
- Criterion 4 (ownership): live export is header-only for admin and customer, so the split cannot be seen live. `test/access-ownership.test.ts` is unchanged and passed (7 tests).
- Criterion 5 (pinned dependency): checked in package.json and package-lock.json. Not a request.
- Criterion 6 (build and tests): trusted test-result.json, exitCode 0.

Counts: 3 passed, 0 failed (the three requests above).
