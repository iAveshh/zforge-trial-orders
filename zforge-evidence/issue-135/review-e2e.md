# End to end

Signed in as staff, through the API. The server clock was Saturday 2026-12-26, 07:48 UTC, and the app takes the time of placing from it, so only the weekend rule could be tried live. No screenshots were taken.

- Criterion 1 (working day before 12:00): not tried live, because it was a Saturday. Shown by the passing cases in `test/delivery.test.ts`.
- Criterion 2 (working day from 12:00): not tried live, for the same reason. Shown by the passing cases in `test/delivery.test.ts`.
- Criterion 3 (weekend): pass. `POST /api/orders/1/place` answered 200 with `deliveryDate` 2026-12-30, the third working day. The order e-mail shows the same date.
- Criterion 4 (placed orders keep their date): pass. Order 1 kept 2026-12-30 after it was shipped, and order 2 kept it after 20 simultaneous place requests (one 200, nineteen 409), read back with `GET /api/orders`. An order placed by the old version was not tried; the code has no migration or job that rewrites the date.
- Criterion 5 (README): nothing to exercise in the app. Shown by the passing README test and by reading `README.md:53`.
