# Review of issue-98 (order source), verify stage

Reviewed: the diff of the PR branch against `origin/main`, read by hand (no `/code-review` run), against `zforge-evidence/issue-98/spec.md` and the ticket snapshot.

## Spec compliance

- AC1 (phone, email, web accepted on POST /api/orders): `test/orders.test.ts` "keeps the source %s that the API call names" (passed).
- AC2 (absent or null means phone): `test/orders.test.ts` "is phone when the API call leaves it out or sends null" (passed).
- AC3 (empty, `Phone`, number, boolean, other word: 400 invalid_input, no order): `test/orders.test.ts` "refuses %s as a source, with 400 and no order" (passed).
- AC4 (form select, phone default; form post refuses a value outside the three): `test/order-page-source.test.ts` "offers phone, email and web..." and "answers the error page and creates no order for a form source that is not offered" (passed).
- AC5 (source on GET /api/orders/:id, GET /api/orders and the POST answer): `test/orders.test.ts` "carries the source on the answer of the add-line call and in the list" and "is phone when the API call leaves it out..." (passed).
- AC6 (order page shows source for staff and the customer of the order): `test/order-page-source.test.ts` "shows the source to staff and to the customer of the order..." (passed).
- AC7 (existing orders read phone after the migration): `test/order-source-migration.test.ts` "gives an existing order the source phone..." (passed).

## Correctness

- `src/orders/input.ts` `readSource` checks the value against the allowlist before the customer lookup, is case-sensitive, and refuses non-strings. Correct.
- `src/orders/store.ts` inserts `source` with a parameter, and SUMMARY selects it, so every order answer carries it. The CSV columns are unchanged. Correct.
- `src/orders/pages.ts` shows the source as a labelled line in the order details. The select offers the three values with phone selected. Correct.
- `docs/api.md` documents the field, the default and the 400 rule. Matches the code.

## Findings and how each was resolved

1. **Migration number differs from the spec (open).** The spec (Design, and AC7's wording "migration 017") names `db/migrations/017_order_source.sql`. The branch has `db/migrations/020_order_source.sql` because migration 017 is already taken by `017_discount_code.sql` on this branch, and commit `ebb9431` renumbered it to 020. The code, the default and the CHECK are as specified. Not fixed here: a different number would collide with the existing migrations. A human should accept the renumbering or amend the spec before merge.
2. **The PR diff contains another ticket's work (open).** Against `origin/main`, the diff also carries issue-97's work: `db/migrations/019_delivery_note.sql`, the delivery-note code and tests, and `zforge-evidence/issue-97/**`. This came in through the merge of issue-97 into this branch. It is not part of issue-98's spec. Not fixed here: removing it would undo the merge. A human should decide whether it belongs in this PR before merge.
3. **Ticket changed after the spec snapshot (open).** The run facts record `ticketChangedAt` 2026-12-25T11:43:36Z, while the snapshot in `zforge-evidence/issue-98/ticket.md` was taken from an issue updated 2026-12-25T08:00:25Z. The snapshot's acceptance criteria still match the spec. The later change was not checked against the spec in this run.
4. **Dead code, unrelated edits:** none found in the source-related files.

No finding was fixed in code during this stage, so no commit was made by this stage.

## Tests

`bash scripts/test.sh && npm run build`: exit 0, 86 test files and 1322 tests passed, typecheck and build passed (`zforge-evidence/issue-98/test-output.txt`, `test-result.json`).
