## Review

Scope: `git diff origin/main...HEAD` for issue-43 (route, store, input, docs, tests). Reviewed against `spec.md` acceptance criteria 1 to 11 and `plan.md`. `git diff` was read directly; `/code-review` and `/simplify` were not run.

## Findings

No open findings.

- Spec compliance: each acceptance criterion has a passing test or a checked doc section (see the AC lines in `pr.md`).
- Correctness: the transaction inserts and locks both rows in ascending warehouse id order; the source check runs before the destination cap; any failure rolls back. Unknown product and unknown warehouse map to 404 through the foreign key names.
- Input: all four fields use the shared whole-number helper with bounds; equal warehouses are refused before the database is touched.
- Dead code: none found in `src/transfers/`.
- Unrelated changes: none. The diff touches only `src/app.ts` (one import and one registration), `docs/api.md`, and `src/transfers/`, plus `test/transfers.test.ts`.
- Docs: the `## Transfers` section and the three error-table rows match the implemented behaviour.

Resolved in this review: nothing needed a fix; no commit was made in this stage.
