# End to end checks

No acceptance criterion could be exercised live this round. The app runs, but its log says "No try-out sessions: sign in is not possible in this run": accounts already existed, so the review sign-in answered 401. The customers page and API need a session.

What was sent, without a session:

- `GET /health`: 200, database and invoice service ok.
- `GET /customers`: 303 to `/sign-in`.
- `GET /api/customers`: 401 `sign_in_required`.
- `review-e2e-1.png` (`/customers`): shows the sign-in page.

These show only that the app is up and the page still needs a sign-in.

By criterion:

- AC1 to AC8: not exercised live, so neither pass nor fail here. Each is judged from tests that passed in zforge's own test run (exit code 0) and from reading the code; `findings.json` names the test for each.

The look of the new table was not checked in a browser. No burst was sent: the change is read-only and adds no query.
