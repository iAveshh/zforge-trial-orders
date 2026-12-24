# Review: issue-29 (returns: pay the money back)

Reviewed: `git diff origin/main...HEAD` (src, db, docs, README, tests) against `zforge-evidence/issue-29/spec.md`.

## Spec compliance

- AC1 (200 with return and `refundedAt`): `refundReturn` in `src/returns/store.ts` stores and returns `refundedAt`; test "answers 200 with the return and its refundedAt set (AC1)". Met.
- AC2 (`not_paid` when no invoice or status open, nothing saved): checked in `refundReturn` before the provider call; test present. Met.
- AC3 (second call `already_refunded`): `refunded_at` checked after the row lock. Met.
- AC4 (provider stand-in, `refundFn` double called once with `refundCents`): `refund` in `src/payments/provider.ts` makes no network call; test "calls the provider once with the return's refundCents (AC4)". Met.
- AC5 (unknown return `not_found`): `notFound('Return')` before any order lock. Met.
- AC6 (`error` gives 502 `refund_failed`, `declined` gives 409 `refund_declined`, both save nothing): both throw before the UPDATE. Met.
- AC7 (GET shows `refundedAt`, `refundCents` unchanged): `listReturns` selects `r.refunded_at`; amount rule unchanged. Met.
- AC8 (concurrent calls refund once): `FOR UPDATE` on the return row, then `lockOrder`. Test "refunds once when two calls for one return run at the same time (AC8)". Met.

## Correctness

- Lock order is return row, then order row, as the spec requires. `recordReturn` locks only the order, so there is no deadlock path.
- The amount is computed server-side under the lock from the stored lines, never from client input.
- Migration `011_refunds.sql` adds nullable columns only. Migrations 009 and 010 are not on main yet; the spec makes #64 and #65 a merge prerequisite. Merge-order dependency, not a defect in this change.
- Docs match the code: the Errors table lists `not_paid`, `already_refunded`, `refund_declined`, `refund_failed`; the Calls column includes the new route where the spec asks.

## Code quality

- Nit (open, not fixed): in `refundReturn`, the second query in `src/returns/store.ts` selects `r.refunded_at AS "refundedAt"`, but the refund path never reads that field. It is harmless and shared with `listReturns`, so it is left as is. Resolution: open, no behaviour change.
- No dead code, no unrelated changes, no dependency changes (no `package.json` change in the diff).

## Result

No blocking findings. One nit left open. No code was changed in this stage, so nothing was committed here.
