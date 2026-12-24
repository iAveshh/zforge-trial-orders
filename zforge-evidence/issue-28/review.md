# Review

Reviewed by reading `git diff origin/main...HEAD` directly (no `/code-review` run). Scope: `src/returns/store.ts`, `src/returns/input.ts`, `src/returns/routes.ts`, `src/app.ts`, `docs/api.md`, `test/returns-api.test.ts`, `test/returns-input.test.ts`. Test run: `test-result.json` shows `bash scripts/test.sh && npm run build` exit 0.

## Spec compliance

Each acceptance criterion of `spec.md` has a matching test in `test/returns-api.test.ts` or `test/returns-input.test.ts`, and the docs cover AC10:

- AC1, AC2 (201 answer, refund = price plus tax, no shipping): `refundCents` comes from `returnRefundCents` over the order line price and tax rate; shipping is never read.
- AC3 (409 `return_not_allowed`, nothing saved): `recordReturn` runs `returnViolations` after `lockOrder` and throws before any insert or stock update.
- AC4 (400 `invalid_input`): `readReturn` in `src/returns/input.ts` checks the object, `state`, `lines` and whole-number `lineId`/`quantity`.
- AC5 (404 for unknown order, POST and GET): POST goes through `lockOrder`; GET calls `getOrder`, which throws `notFound`.
- AC6, AC7 (unopened restocks, damaged does not): the `UPDATE products` loop runs only when `state === 'unopened'`, in the same transaction.
- AC8 (concurrent returns): the order lock is taken before the returned-pieces read and the rules check.
- AC9 (list order, refund recomputed): `listReturns` orders by `r.id, rl.id` and replays `before` per line, matching the POST answer.
- AC10 (docs): `docs/api.md` has the Returns section and the `return_not_allowed` row, and lists the POST and GET in the error rows.
- AC11: `bash scripts/test.sh` passes (see `test-result.json`).

## Correctness

- Lock order: `lockOrder` precedes the shipment, line and returned-piece reads, so the rules see the current state.
- Duplicate `lineId` entries in one request: the rules sum them per line, the stock update sums them per product, and `returnRefundCents` groups them per line. All three agree.
- Unknown `lineId` in a request: `byId.get` could be undefined in the refund mapping, but `returnViolations` reports "not a line of this order" first and the function throws before that code runs.
- Empty `lines`: the rules report it before the refund mapping runs.
- SQL uses bound parameters, including `ANY($1::int[])`; `sum(...)::int` avoids the bigint-as-string issue.
- `readWhole` with `max: MAX_ID` bounds `lineId` and `quantity` in both directions, so zero and negative values reach the rules and give 409.

Findings: none. No open items.

## Code quality

- No dead code or unrelated changes in the source diff. No migration; `005_returns.sql`, the rules module and the refund module are untouched.
- Documentation matches the code.
- No `package.json` or dependency change.
