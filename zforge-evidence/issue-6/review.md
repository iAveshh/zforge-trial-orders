# Review of issue-6 (orders CSV export)

Scope: the nine files in `zforge-work/changed-files.txt`, which are the files this change adds or edits against the default branch. Every other file is already on the default branch unchanged. A diff against the older commit `4bb30bc` (issue-7) shows deletions of issue-7 files, `test/customer-page.test.ts` and changes to `src/customers/routes.ts`; those files are not on the list, so they are branch history from before this change, not part of it. The change was reviewed against that list, not against the full branch history.

Spec compliance: each acceptance criterion AC1 to AC12 has a test or a check (`test/orders-csv.test.ts`, `test/orders.test.ts`, `docs/api.md`, `bash scripts/test.sh`, `npm run build`).

Test evidence, with its exact source:
- Workflow record (`test-result.json`): `bash scripts/test.sh && npm run build`, exit 0, 120 of 120 tests passed, recorded before the cleanup commit below.
- Post-cleanup runs (my own, on the commit `985f0d1`): `bash scripts/test.sh` showed 12 of 12 test files and 120 of 120 tests passed, no error output; `npm run build` showed no error output. The exit codes of these two post-cleanup runs were not captured.

Review method: `/code-review` at medium level (3 findings, below), and `/simplify` (its four angles, run inline rather than as four parallel agents, because the diff is small). A pattern scan and a read of the new test file and `src/app.ts` were run for the security review.

## Simplify result

- Fixed: `listOrderExport` repeated the query of `listOrders`; it now calls `listOrders(pool)`. Fixed: `SUMMARY` was exported with no outside user; the export is removed. Committed as `985f0d1` ("Reuse listOrders in the CSV export"), pushed to `zforge/issue-6`.
- Skipped: `csv.ts` has `toISOString().slice(0, 10)`, the same expression as `day` in `pages.ts`. Sharing it means changing `pages.ts` for a helper move that is outside this change's purpose; skipped.
- Efficiency: the two queries stay sequential on purpose. Finding 3 below would be fixed by running both in one read-only transaction; until then they are two fixed-count queries, with no per-order query.
- Altitude: no change needed. The export reuses the order summary query and the invoice's `orderTotals`, with no special case in shared code.

## Code review findings (open, none fixed)

1. Open (important). The `total` column includes cancelled orders at their full total, and draft orders with no lines at the flat shipping amount (7.50). The bookkeeper may read these as billable. The spec records this as a risk, and the spec states that "every order" includes draft and cancelled orders by design (AC3, and the assumption on "every order"). It is a decision for the human reviewer. Not fixed: skipping rows or adding a column changes the agreed behaviour or header. Location: `src/orders/store.ts` (`listOrderExport`).
2. Open (nit, known limit). Text fields starting with `=`, `+`, `-` or `@` are written unchanged, so a spreadsheet can evaluate customer names as formulas. The spec accepts this by the requester's revision (no apostrophe prefix). Location: `src/orders/csv.ts` (`csvField`).
3. Open (nit). `listOrderExport` reads the order summaries and the lines in two separate queries, not in one snapshot. A concurrent change between the two reads can mix two states of one order. Fix would be a single read-only transaction. Location: `src/orders/store.ts`.

No correctness bug was found in the CSV escaping, the CRLF line endings, the header, the date format or the total computation. The `text` reply kind leaves `json` and `page` replies unchanged.
