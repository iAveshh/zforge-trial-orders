# Review

Reviewed by reading `git diff origin/main...HEAD` directly (no `/code-review` run; the skill's review was done by reading the diff). Scope: `src/returns/store.ts`, `src/returns/input.ts`, `src/returns/routes.ts`, `src/returns/rules.ts`, `src/returns/refund.ts` (unchanged), `src/app.ts`, `docs/api.md`, `test/returns-api.test.ts`, `test/returns-input.test.ts`. Test run: `test-result.json` and `test-output.txt` show `bash scripts/test.sh && npm run build` exit 0 (346 tests passed in 26 files, build exit 0).

## Spec compliance

Each acceptance criterion of `spec.md` has a test or a matching code path:

- AC1, AC2 (201 answer, refund = price plus tax, no shipping): `test/returns-api.test.ts` "records a return of one piece and answers 201 with its refund (AC1, AC2)" and "refunds the price and tax of two pieces, never the shipping (AC2)". `refundCents` comes from `returnRefundCents` over the order line price and tax rate; shipping is never read.
- AC3 (409 `return_not_allowed`, nothing saved): `recordReturn` runs `returnViolations` after `lockOrder` and throws before any insert or stock update. Refusal tests cover not shipped, no shipment, lines of another order, empty lines, zero quantity, requested before shipping, more than 30 days after shipping, and pieces over the shipped count.
- AC4 (400 `invalid_input`): `test/returns-input.test.ts` "refuses ... with 400 invalid_input" covers the array body, missing state, bad state, non-array lines, non-object line, fractional lineId, lineId and quantity over `MAX_ID` and a text quantity; `test/returns-api.test.ts` covers an array body over HTTP.
- AC5 (404 for an unknown order, POST and GET): "answers 404 for a return of an unknown order (AC5)" and "answers 404 for an unknown order and an empty list for an order with no returns".
- AC6, AC7 (unopened restocks, damaged does not): "puts unopened pieces back into stock, and leaves it alone for damaged ones (AC6, AC7)", "puts back each product of an unopened return by its pieces" and "keeps the stock of a damaged return as it was (AC7)". The `UPDATE products` loop runs only when `state === 'unopened'`, in the same transaction.
- AC8 (concurrent returns): "lets only one of two simultaneous returns take the last pieces, and stocks it once (AC8)". The order lock is taken before the returned-pieces read and the rules check.
- AC9 (list order, refund recomputed): "lists the returns oldest first, with the refunds the POST answers gave" and "keeps each refund when a later return has the earlier created_at (AC9)". `listReturns` orders by `r.id, rl.id` and replays `before` per line.
- AC10 (docs): `docs/api.md` has the Returns section, the `return_not_allowed` row, and the POST and GET added to the `invalid_input`, `too_large`, `foreign_origin`, `not_found` (GET and POST) and `internal_error` rows, as the spec asks.
- AC11: `bash scripts/test.sh` passes (see `test-result.json`).

## Correctness

- Lock order: `lockOrder` precedes the shipment, line and returned-piece reads, so the rules see the current state.
- Duplicate `lineId` entries in one request: the rules sum them per line, the stock update sums them per product, and `returnRefundCents` groups them per line. In the list, rows of one return are priced against the pieces returned before that return, so the POST and GET refunds agree.
- Unknown `lineId`: `returnViolations` reports "not a line of this order" and the function throws before the refund mapping runs, so `byId.get(...)!` is never undefined there.
- Empty `lines`: the rules report it before the refund mapping runs.
- SQL uses bound parameters, including `ANY($1::int[])`; `sum(...)::int` avoids the bigint-as-string issue.
- `readWhole` with `max: MAX_ID` bounds `lineId` and `quantity` in both directions, so zero and negative values reach the rules and give 409.

Findings: none. No code was changed in this stage, so there is nothing to commit.

## Code quality

- No dead code or unrelated changes in the source diff. No migration; `005_returns.sql`, the rules module and the refund module are unchanged by this branch.
- Documentation matches the code.
- No `package.json` or dependency change.
