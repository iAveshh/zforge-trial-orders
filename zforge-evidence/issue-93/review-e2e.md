# End to end: issue-93 (invoice state in the order list)

App: http://127.0.0.1:3000 (ready, /health 200 with database and invoice service ok). Checks sent with `review http` (api) and `review screenshot` (browser). Signed-in requests used the review accounts from the app log.

Test data created in the review database (throwaway): product RV-1; customer 1 orders #1 (draft), #2 (placed, no invoice), #3 (placed, invoice INV-2026-00001 open), #4 (placed, invoice INV-2026-00002 paid); customer 2 with account and order #5 (draft).

## Criteria

- AC1, Invoice column header after Status: pass. GET /orders as admin and as customer.
- AC2, none for no invoice: pass. Orders #1 and #2 show none.
- AC3, open for an unpaid invoice: pass. Order #3 shows open.
- AC4, paid for a paid invoice: pass. Order #4 shows paid.
- AC5, other columns, order and sort links unchanged: pass. Headers and sort links present; diff adds only the Invoice cell and header.
- AC6, JSON and CSV unchanged: pass. GET /api/orders has no invoice field; CSV header unchanged.
- AC7, tests and build: pass. Trusted results in zforge-evidence/issue-93/test-result.json (exit 0) and test-output.txt.
- AC8, same state as the invoice page: pass. Order #3 open matches GET /invoices/1 (open); order #4 paid matches GET /invoices/2 (paid).
- AC9, customer sees the column for its own orders only: pass. Customer 1's list omits order #5 of customer 2; admin list shows #5 as none. Customer 2's own view was not fetched directly because its session cookie is hidden; the automated test for this case passed.

## Screenshot

- review-e2e-1.png: shows the sign-in page, not the order list. The browser check sends no session cookie, so it cannot show a signed-in page. It is not counted as a criterion check; the list HTML was checked above with session cookies.

## Counts

Criteria checked: 9 passed, 0 failed.
