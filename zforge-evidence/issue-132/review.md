# Review: issue-132

Reviewed `git diff origin/main...HEAD` (source, tests, docs) against spec.md, after the merge of the default branch and the conflict resolution. `/code-review` and `/simplify` were not used; the diff was read directly. `bash scripts/test.sh` and `npm run build` passed on the merged code.

## Acceptance criteria

- AC1: met. The handler returns `getOrder` unwrapped. Tested in test/orders-read.test.ts for a draft and for a shipped order before and after invoicing, as admin and staff.
- AC2: met. `getOrder` answers 404 `not_found` for an unknown id. Tested.
- AC3: met. `customerAllowed` plus `assertOrderOf` before any read. Own order 200; a foreign order answers the same body as an unknown id. Tested.
- AC4: met. The existing gate answers 401 `sign_in_required`. Tested.
- AC5: met. docs/api.md has the table row, the access rule and both error rows. Tested in test/docs.test.ts.

## Correctness and quality

- The handler follows the order page `GET /orders/:id`. No new query, store function or migration.
- No dead code and no unrelated changes in source, tests or docs.
- Edge case: an id that is not a valid positive whole number matches no route (existing behaviour, as the spec says). No test of its own for this call.

## Other changes merged in (issue-133, issue-143)

- Routes: `POST /api/products/scan` (issue-143) does not clash with `GET /api/orders/:id`. issue-133 adds no route.
- Access rules: the scan route is not for customers, so the customer route list still has eleven entries, as the test says.
- Names and numbers: no new migration or error code in this change, so nothing clashes with `021_product_barcode.sql` or `barcode_taken`. `payment failed` logging does not touch this call.
- docs/api.md and test/docs.test.ts were the conflicting files. Both sides are present: the `not_found` and `internal_error` rows name the scan route and the new call, both test blocks remain, and no conflict markers are left.

## Findings

No findings to fix. None open.
