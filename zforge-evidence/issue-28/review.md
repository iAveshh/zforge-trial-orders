# Review

Reviewed by reading `git diff origin/main...HEAD` myself (no `/code-review` run). Scope: `src/returns/store.ts`, `src/returns/input.ts`, `src/returns/routes.ts`, `src/app.ts`, `docs/api.md`, `test/returns-api.test.ts`, `test/returns-input.test.ts`.

## Spec compliance

Each acceptance criterion of `spec.md` has a matching test in `test/returns-api.test.ts` or `test/returns-input.test.ts`:

- AC1, AC2 (201 answer, refund = price plus tax, no shipping): tests "records a return of one piece", "refunds the price and tax of two pieces".
- AC3 (409 `return_not_allowed`, nothing saved): tests for not shipped, no shipment, before shipping, after 30 days, empty lines, foreign line, zero quantity, too many pieces.
- AC4 (400 `invalid_input`): `test/returns-input.test.ts` and the body checks in the API test.
- AC5 (404 for unknown order, POST and GET): tests "answers 404 for a return of an unknown order" and the list test.
- AC6, AC7 (unopened restocks, damaged does not): tests "puts unopened pieces back into stock...", "keeps the stock of a damaged return as it was", "puts back each product...".
- AC8 (concurrent returns): test "lets only one of two simultaneous returns take the last pieces".
- AC9 (list order, refund recomputed, created_at swap): tests "lists the returns oldest first...", "keeps each refund when a later return has the earlier created_at".
- AC10 (docs): `docs/api.md` has the Returns section and the `return_not_allowed` row.
- AC11 (tests, `scripts/test.sh` passes): `test-result.json` exit 0, 327 tests passed.

## Correctness

- `recordReturn` locks the order before reading the pieces returned and runs `returnViolations` after the lock. The insert and stock update share the transaction, so a refused return changes nothing.
- Duplicate `lineId` entries in one request: the rules sum them per line, the stock update sums them per product, and `returnRefundCents` groups them per line. All three agree.
- The list recomputes `refundCents` in `id` order, which matches the POST answer for each return.
- All SQL uses bound parameters, including `ANY($1::int[])`.
- Input checks run before the store, and `readWhole` bounds `lineId` and `quantity` by `MAX_ID`.

Findings: none. No open items.

## Code quality

- No dead code or unrelated changes in the source diff. The change adds no migration and does not touch `005_returns.sql`, the rules module or the refund module.
- Documentation matches the code: the error table rows list the POST and GET calls as the spec requires.
- No `package.json` or dependency change.
