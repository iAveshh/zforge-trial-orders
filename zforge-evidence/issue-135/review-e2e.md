# End to end

Signed in as the try-out admin. The server clock stood on Saturday 2026-12-26, 11:00 UTC, and cannot be set through the API, so the weekday rules could not be tried live. No screenshots were taken; the order page was read as HTML.

- AC1 (working day before 12:00): not exercised live; shown by the passing tests in `test/delivery.test.ts`.
- AC2 (working day from 12:00): not exercised live; shown by the passing tests in `test/delivery.test.ts`.
- AC3 (weekend): pass. `POST /api/orders/1/place` answered 200 with `deliveryDate` 2026-12-30, the third working day after Saturday.
- AC4 (a placed order keeps its date): pass. After `POST /api/orders/1/ship`, `GET /api/orders` and `GET /orders/1` still show 2026-12-30. An order placed under the old code was not tried; the code has no other write of a computed date.
- AC5 (README): not an application check; shown by the README test.

Load: 20 simultaneous `POST /api/orders/2/place` gave one 200 and nineteen 409, no 5xx and no timeout; order 2 reads back as placed with 2026-12-30.
