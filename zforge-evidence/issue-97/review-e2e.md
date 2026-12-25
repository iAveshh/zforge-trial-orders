# End to end, issue-97 (PR 113), round 4

App at http://127.0.0.1:3000 was up. The health check passed. The sign-in set-up failed in this run ("wrong credentials", "No try-out sessions" in app.log), so no signed-in session was available. I did not guess passwords or create accounts.

What was exercised:

- `GET /health`: 200, `{"status":"ok","database":"ok","invoiceService":"ok"}`. Passed. Not an acceptance criterion.
- `GET /api/customers`: 401 `sign_in_required`. The API needs a session.
- `GET /orders/new` (screenshot `review-e2e-1.png`): shows the sign-in page, not the new-order form.

Criterion by criterion:

1. Form and `POST /api/orders` take an optional `deliveryNote` of at most 200 characters. Not exercised end to end (no session; the form screenshot shows sign-in). Verdict rests on the code (`src/orders/input.ts:34`, `src/orders/pages.ts:46`) and the trusted run (`test-output.txt`, exit 0, 1354 tests passed, including the 200/201 and 400 tests in `test/orders.test.ts`).
2. The order has `deliveryNote` (or `null`), and the order page shows it under "Delivery note". Not exercised end to end (no session). Verdict rests on `src/orders/store.ts` getOrder, `src/orders/pages.ts:54-56`, and the trusted run's order-page and API tests.
3. Orders created before the change have `deliveryNote` `null`. Not exercised end to end (no pre-change order can be read). Verdict rests on migration 019 (nullable column, no backfill) and the trusted run's `test/delivery-note-migration.test.ts`.

Counts: 1 check passed (health), 0 failed. The three criteria were checked against the code and the trusted test run, not against a signed-in app, as stated above. A person who can sign in to the running app should confirm criteria 1 and 2 on the form and the order page.
