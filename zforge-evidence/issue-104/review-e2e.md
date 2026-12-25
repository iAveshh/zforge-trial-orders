# End to end review, issue-104 (PR 119), round 3

App: http://127.0.0.1:3000 (started by zforge; ready at /health). Checked through `review http` only. No browser screenshots were taken: the change is a file export with no page to look at.

## Requests sent

1. `GET /api/orders.csv` as the admin try-out account: PASS. HTTP 200, `content-type: text/csv; charset=utf-8`, `content-disposition: attachment; filename="orders.csv"`, body is the header row `order,customer,status,created,delivery,total`. Covers criterion 3.
2. `GET /api/orders.csv` as the customer try-out account: PASS. Same status and headers, header row only. Covers criteria 3 and 4 (no other user's rows visible).
3. `GET /api/orders.csv` as the staff try-out account: PASS. Same status and headers, header row only. Covers criteria 3 and 4.

## Criteria

- Criterion 1 (csv-stringify writes the export): checked in the source and by search, not by request. Not counted in the counts below.
- Criterion 2 (byte-identical body for the vectors): the golden tests pass in the trusted test output. The live check returned the header-only export; the throwaway database holds no order rows, so the vectors were not compared live. Not counted below.
- Criterion 5 and 6: checked from package.json, the trusted test result and the test output. Not counted below.

The counts below are the three requests above.
