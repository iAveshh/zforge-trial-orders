# End to end checks

No criterion could be tried on the running app. The app ran, but sign-in was not possible in this run, so every request to the products page was sent to the sign-in page.

The app log says "accounts exist; first account not created", then a 401 for the review account, then "No try-out sessions: sign in is not possible in this run." This is the review setup, not this change.

All five criteria are shown by passing tests instead. They are not counted as passed or failed here.

| Criterion | Sent to the app | Answer | Live result | Shown by |
| --- | --- | --- | --- | --- |
| 1 | `GET /products` with q = `zzz` | 303 to /sign-in | not checked | test (AC1, AC2) |
| 2 | the same request | 303 to /sign-in | not checked | test (AC1, AC2) |
| 3 | `GET /products?q=%3Cb%3Ebold%3C%2Fb%3E` (encoded, after the shell rules refused the plain form) | 303 to /sign-in | not checked | test (AC3) |
| 4 | `GET /products` with q = `bolt` | 303 to /sign-in | not checked | test (AC4) |
| 5 | `GET /products`, and with q = two spaces | 303 to /sign-in, both | not checked | test (AC5) |

Screenshot of `/products` without a session: `review-e2e-1.png`.

The earlier high finding (a quote in the search text) was checked in the code and by its new passing test. It was not tried again live.

The merged change issue-207 only alters two links on the overview. It does not clash with this change.
