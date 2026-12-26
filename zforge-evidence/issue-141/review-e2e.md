# End to end checks

The app was running, but no signed-in session was available: `zforge-work/e2e/app.log` ends with "No try-out sessions: sign in is not possible in this run", after its session script got a 401. The order pages need a session, so the zone itself **could not be seen live in this round**. No criterion is counted as passed or failed here.

What was sent, all without a session:

- `GET /health`: 200, database and invoice service ok.
- `GET /orders/1`, `GET /orders/2`, `GET /orders/3`: 303 to `/sign-in`, so nothing of an order is shown when signed out.
- `GET /orders`: 303 to `/sign-in`.
- Screenshot of `/orders/1` without a session: `review-e2e-1.png`.

Criterion by criterion:

1. Local: not exercised live (`GET /orders/1` answers 303). Shown by `test/order-page-zone.test.ts`.
2. National: not exercised live (`GET /orders/2` answers 303). Shown by the same test file.
3. Abroad: not exercised live (`GET /orders/3` answers 303). Shown by the same test file.
4. Helper decides: not exercised live. Shown by the same test file and by reading the code.
5. Customer view: not exercised live, no customer session. Shown by the same test file.
6. No zone on the list: not exercised live (`GET /orders` answers 303). Shown by the same test file.

zforge's own test run passed (`test-result.json`, exit code 0). Round 1 did see all six criteria live, with sessions.
