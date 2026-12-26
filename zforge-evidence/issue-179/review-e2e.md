# End to end checks

Sent with `review http` to the running app, using its try-out admin, staff and customer sessions. Three orders were created for customer 1.

- AC1: pass. `GET /orders/1` as staff, order placed: Created 2026-12-26, then Placed 2026-12-26.
- AC2: pass. `GET /orders/1` as admin, after shipping: Status shipped, Created 2026-12-26, then Placed 2026-12-26.
- AC3: pass. `GET /orders/1` as admin, while still a draft: Created shown, no Placed entry.
- AC4: pass. `GET /orders/2` (cancelled as a draft) and `GET /orders/3` (cancelled after placing, `placedAt` still set): Status cancelled, no Placed entry.
- AC5: pass. `GET /orders/1` as the order's customer, order placed: the same Placed entry as staff.

Limits:

- The live orders were created and placed on the same day, so the live pages alone cannot show that the two dates are not mixed up. The change's tests use different days for that, and zforge's test run passed.
- No screenshots were taken: the pages need a session, and the check was made on the returned HTML.
