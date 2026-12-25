# End to end review: issue-101, PR 110

The app was running at http://127.0.0.1:3000 (health check 200, database and invoice service ok).

## Requests sent

| Criterion | Check | Result |
|---|---|---|
| all | `review http GET /health` | pass: 200, `{"status":"ok","database":"ok","invoiceService":"ok"}` |
| 6 | `review http GET /api/orders` as the admin try-out account | pass: 200, `{"orders":[]}` |
| 6 | `review http GET /api/orders.csv` as the admin try-out account | pass: 200, `text/csv`, header row `order,customer,status,created,delivery,total` |
| 6 | `review screenshot /orders 1` (anonymous browser) | not a check of the page: the browser sent no session and got the sign-in page (`review-e2e-1.png`) |

## Criterion by criterion

1. Exports of `totals.ts` and `price.ts`: checked by reading the files (not an app check). Pass.
2. Same results for every input: checked by the trusted test run (`test/totals.test.ts`, 10 tests passed). Pass.
3. Imports: checked by search across `src/`, `test/` and `scripts/`. Pass.
4. `bash scripts/test.sh`: exit 0, 1295 tests passed (trusted run). Pass.
5. `npm run build`: exit 0 (trusted run). Pass.
6. No visible change: the existing page, CSV, invoice, returns and refund tests pass unchanged. The running app was checked with the orders list (200, empty) and the CSV (200, header only). The review database has no orders or products, so the totals were not compared through the running app. Pass with that limit.

## Notes

- `zforge-work/e2e/app.log` prints the try-out passwords and session cookies. That comes from `scripts/start-review.sh`, which this change does not touch, so it is not a finding here.
- The screenshot `review-e2e-1.png` shows the sign-in page, not the orders page.
