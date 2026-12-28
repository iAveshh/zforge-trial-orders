# End to end checks

No criterion could be tried on the running app this round, because no signed-in session was available. All four are shown by passing tests instead.

The app was running and healthy: `GET /health` answered 200. The step that prepares the review sessions failed to sign in (`zforge-work/e2e/app.log`: 401, then "sign in is not possible in this run"). That is a problem of the review setup, not shown to come from this change.

- Request sent for all four criteria: `GET /reports/stock` answered 303 to `/sign-in`. The report stays closed to a signed-out visitor.
- `review-e2e-1.png`: the same address in a browser, also without a session.

By criterion:

- Criterion 1: **not tried live**. Shown by the test "counts the products and the out-of-stock ones above the table".
- Criterion 2: **not tried live**. Shown by the test "says product for one, and counts a zero Total as out of stock at any reorder level".
- Criterion 3: **not tried live**. Shown by the same test as criterion 2.
- Criterion 4: **not tried live**. Shown by the test "has headers and no body rows when there are no products (AC10)".

How the new line looks on the page was not seen.

The merged change issue-207 only alters two links on the overview. It does not clash with this change.
