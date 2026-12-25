# Review: issue 49, sign-in and rights on orders

Reviewed: the diff against origin/main (44 files), the spec, the gate in `src/app.ts`, `src/accounts/access.ts`, the route files for orders, invoices and returns, the customer view in the pages and layout, `vitest.config.ts`, and the README and API docs.

## Spec compliance

- AC1 to AC3 (gate, open routes, admin and staff unchanged): the gate runs in one place (`src/app.ts`) before the route lookup, and the open routes are the five exact method and path pairs in `src/accounts/access.ts`.
- AC4 and AC5 (customer ownership): every listed handler checks the owner before it calls another service. Print routes check the owner before the invoice service is asked. A foreign id gets the same 404 text as an unknown one.
- AC6 and AC7 (deny by default for customers): a route answers 403 `not_allowed` to a customer unless it sets `customerAllowed: true`. Unknown paths answer 403 for a customer.
- AC8 (customer view): no action forms, no "New order" link, no product list, no e-mail section, Orders-only navigation, and `/` redirects to `/orders`.
- AC9 to AC12: `/api/me` reports the customer; an expired session is treated as no session; body and Origin checks run before the session check; the docs and README state the rule.

## Findings

1. Fixed (commit e19673a, pushed to the PR branch). The error path of `createApp` looked the same session up a second time for any request that had already looked it up, for example an API call with an expired session that gets 401. The spec says no second lookup happens in one request. The catch now looks up only when the request has not looked up yet. The test command and the build pass after the fix.

2. Open, nit. `vitest.config.ts` runs the staff project over a hand-typed list of route test files (`STAFF_FILES`). A route test file added later does not run with a staff session unless someone adds it to that list. Criterion 3 holds for the files in the list. Left open: a fix belongs in the test configuration, and the human reviewer may prefer a glob.

3. Open, nit. A request with a foreign Origin or a refused body, and a session cookie, still does one session lookup, so that its error page shows the right navigation. The answer itself does not depend on that lookup, and the spec only orders the answer before the session check. Left open for a human decision: either accept the lookup, or build the error page without a viewer.

No finding blocks the change.
