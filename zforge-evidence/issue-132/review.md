# Review: issue-132

Reviewed `git diff origin/main...HEAD` (source, tests, docs) against spec.md and plan.md. `/code-review` and `/simplify` were not used; the diff was read directly.

## Acceptance criteria

- AC1: met. The handler returns `getOrder` unwrapped. Tested in test/orders-read.test.ts for a draft and for a shipped order before and after invoicing, as admin and staff.
- AC2: met. `getOrder` answers 404 `not_found` for an unknown id. Tested.
- AC3: met. `customerAllowed` plus `assertOrderOf` before any read. Own order 200; a foreign order answers the same body as an unknown id. Tested.
- AC4: met. The existing gate answers 401 `sign_in_required`. Tested.
- AC5: met. docs/api.md has the table row, the access rule and both error rows. Tested in test/docs.test.ts.

## Correctness and quality

- The handler follows the order page `GET /orders/:id`. No new query, store function or migration.
- The path does not clash with `/api/orders.csv` or `/api/orders/:id/returns`.
- The two typed lists of customer routes are updated, and the test name says eleven.
- No dead code and no unrelated changes in source, tests or docs.
- Edge case: an id that is not a valid positive whole number matches no route (existing behaviour, as the spec says). No test of its own for this call.

## Findings

No findings to fix. None open.
