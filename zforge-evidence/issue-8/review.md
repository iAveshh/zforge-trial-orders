# Review

Scope: the diff of the branch against base commit 1403c2c (the commit the branch was cut from, because `main` is not a local ref in this run). The code review and the four-angle batch covered `cdaf366`. Commit `098819e` came after them and changes only `test/orders.test.ts`, turning the form test's loop into `it.each(['0', '-5'])`. It was checked by the test run (108 passed) and the build, not separately reviewed.

## Spec compliance

- AC1 (quantity 0 through the API is 400 `invalid_input`, no line saved): "refuses a quantity that is zero" in `test/orders.test.ts`.
- AC2 (quantity -5 through the API): "refuses a quantity that is minus five".
- AC3 (0 and -5 through the form show the quantity problem): "shows the reason when a quantity of 0 is typed into the form" and "shows the reason when a quantity of -5 is typed into the form" (status 400, text "Quantity must be at least 1").
- AC4 (quantity 1 through the API is 201): "adds a line with quantity 1 through the API".
- AC5 (quantity 1 through the form redirects to the order page): "adds a line with quantity 1 through the order form" (303, location `/orders/<id>`).
- AC6 (existing refusals unchanged): the existing `it.each` rows (a fraction, text, far too large, missing) remain in the same table.

## Correctness

- `src/orders/input.ts`: `readWhole` enforces `min` (`src/http/input.ts:34`, message "Quantity must be at least 1"). The API path throws it through `invalid()` as `invalid_input`.
- The form path: `src/orders/routes.ts:81-82` passes `formWhole(quantity)` to `add`, which calls `readLine` (`routes.ts:15-16`). So the form uses the same minimum. `src/app.ts` renders the thrown `AppError` as the 400 error page.

## Callers of the quantity read

Searched the repository for `readLine(`, `quantity` and `addLine(`:
- `readLine` has one caller: `add` in `src/orders/routes.ts:16`, used by the API route and the form route. No other reader is affected.
- `addLine` is also called by `src/seed.ts:57` with quantities 5, 5, 40, 2 and 24 (`seed.ts:62-66`). These bypass `readLine`, and all are positive.
- `test/helpers/orders.ts:17-19` defaults to quantity 1. The quantities in `test/orders.test.ts` are 1, 2, 3, 4 and 2, plus the new refusal cases, which expect 400.
- `test-data/pricing-cases.json` and `invoice-service/` hold their own line quantities and do not go through `readLine`. Their values are all positive except the boolean `true` that `invoice-service/test_server.py:66` sends on purpose to the invoice service's own validator, which rejects it. None of them reaches the order quantity read.

## Code quality

- The production change is one line. No dead code, no unrelated edits in `src/` or `test/`.
- The refusal probe is named "Quantity probe" so the absence check on the order page is meaningful.

## /code-review (default level, local, no posting)

One finding, a nit: `zforge-evidence/issue-8/pr.md` still read as a plan ("Planned:", "Not built yet"). Outcome: no code change; `pr.md` is rewritten at verify time with the built and tested state.

## /simplify

The skill's instructions were loaded and invoked twice; both times it returned its instructions without findings, so its own four-agent phase did not run. To complete the review I ran its four angles myself as one concurrent batch of read-only agents (reuse, simplification, efficiency, altitude) over the same scope.

Results:
- Applied: the form test looped over `['0', '-5']` inside one `it`, so a failure did not name the quantity. It is now `it.each(['0', '-5'])`. Commit `098819e` on `zforge/issue-8`. Tests pass (108 tests, 11 files) and the build runs clean after the change.
- Skipped, with reasons:
  - A database `CHECK (quantity > 0)` on `order_lines` (altitude). The spec rejected it as an alternative for this change; a constraint can come later as a separate migration.
  - A shared helper or constant for the repeated probe name and absence assertion (reuse). It would add indirection for two uses.
  - Merging the two "quantity 1" tests (reuse). They check different layers, the JSON API and the form.
  - `Promise.all` in test setup (efficiency). It saves milliseconds, and the form-post loop must stay sequential.
  - The `100_001` literal in the `it.each` table (reuse). It predates this change and is outside the diff.
  - Exporting `MAX_QUANTITY` (altitude). A naming point with no depth problem.

## Findings

No open finding. The `/code-review` nit was resolved by rewriting `pr.md`. The `/simplify` item applied in `098819e`, and the skipped items are listed above with reasons.
