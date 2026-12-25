# End to end: issue-92 (Overdue mark in the order list)

App checked at http://127.0.0.1:3000 (`/health` answered 200 with database and invoice service ok). Test data made through `review http` with the staff session: product 1 (REV-1), customer 2, orders 1 to 4.

- Order 1: draft.
- Order 2: placed. Delivery date 2026-12-30 (placing sets it five days after today).
- Order 3: shipped.
- Order 4: cancelled.

The app sets a placed order's delivery date to five days after placing, so no placed order can have a past delivery date through the running app. A past date was set only in the trusted test run, by a direct database update. Criterion 1 is therefore not exercised end to end here.

## Checks

- AC2 (placed, delivery on or after today: no mark): `GET /orders` as staff. Row #2 reads `placed`, delivery 2026-12-30, no `Overdue`. **Pass.** Evidence: `review-e2e-1.png` is a sign-in page, because the screenshot tool sends no session cookie, so the list was checked as text from the `GET /orders` response, not from the image.
- AC3 (draft: never marked): `GET /orders`. Row #1 reads `draft`, no delivery date, no `Overdue`. **Pass.**
- AC4 (shipped: never marked): `GET /orders`. Row #3 reads `shipped`, no `Overdue`. **Pass.** Its delivery date is in the future, so this check does not test the status rule. The trusted test "does not mark a shipped order, even with a past delivery date" covers that.
- AC5 (cancelled: never marked): `GET /orders`. Row #4 reads `cancelled`, no `Overdue`. **Pass.** Same caveat as AC4; the trusted test "does not mark a cancelled order, even with a past delivery date" covers the past-date case.
- AC7 (order page, customer-detail table, CSV unchanged): `GET /orders/2`, `GET /customers/2` and `GET /api/orders.csv` contain no `Overdue`. **Pass.**
- AC1 (placed, past delivery date: marked): not exercised end to end; no past date can be produced through the app. Checked by the trusted test "marks a placed order whose delivery date is in the past" (passed, `zforge-evidence/issue-92/test-output.txt`) and by `src/orders/pages.ts:45`.
- AC6 (customer list shows the same mark): not exercised end to end; the customer account (customer 1) has no orders. Checked by the trusted test "shows the mark to a customer on its own list, and the staff row for the same order matches" (passed) and by the single row template at `src/orders/pages.ts:45`, which renders the same for both views.
- AC8 (tests and build): from the trusted run (`zforge-evidence/issue-92/test-result.json`, exit 0, `bash scripts/test.sh && npm run build`). Not an app request.

Counts: 5 checked end to end, all passed (AC2, AC3, AC4, AC5, AC7). 0 failed.
