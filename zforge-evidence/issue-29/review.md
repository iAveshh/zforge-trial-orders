# Review: issue-29 (returns: pay the money back)

Reviewed in the verify stage: `git diff origin/main...HEAD` (src, db, docs, README, tests) against `zforge-evidence/issue-29/spec.md`. No code was changed in this stage, so nothing was committed here.

## Spec compliance

- AC1 (200 with the return and `refundedAt`): `refundReturn` in `src/returns/store.ts` stores `refunded_at` and returns it; route `src/returns/routes.ts`. Test "answers 200 with the return and its refundedAt set (AC1)" in `test/returns-refund.test.ts`. Met.
- AC2 (`not_paid` when the invoice is missing or open, nothing saved): checked in `refundReturn` before the provider is called and before the UPDATE. Tests "refuses a return whose invoice is open or missing, and saves nothing (AC2)". Met.
- AC3 (second call `already_refunded`, changes nothing): `refunded_at` is checked after the return row lock. Test "answers 409 already_refunded to a second call, and the GET shows the refund (AC3, AC7)". Met.
- AC4 (provider stand-in, `refundFn` double called once with `refundCents`): `refund` in `src/payments/provider.ts` makes no network call. Test "calls the provider once with the return's refundCents (AC4)" asserts one call with 400. Met.
- AC5 (unknown return `not_found`): `notFound('Return')` is thrown before any order lock. Tests "answers 404 not_found for an unknown return and for a malformed id (AC5)" and "answers 404 not_found for an unknown return, and the message names the return (AC5)". Met.
- AC6 (`error` gives 502 `refund_failed`, `declined` gives 409 `refund_declined`, both save nothing and leave `refundedAt` null): both throw before the UPDATE. Tests "answers 409 refund_declined and saves nothing (AC6)" and "answers 502 refund_failed and saves nothing (AC6)". Met.
- AC7 (GET shows `refundedAt`, `refundCents` unchanged): `listReturns` selects `r.refunded_at` and keeps the amount rule. Tests "stores the amount the GET answer shows for a partial return after an earlier one (AC7)" and "lists refundedAt as null for each return" in `test/returns-api.test.ts`. Met.
- AC8 (two concurrent calls refund once): `FOR UPDATE` on the return row, then `lockOrder`. Test "refunds once when two calls for one return run at the same time (AC8)". Met.

## Correctness

- Lock order is return row, then order row, as the spec requires. `recordReturn` locks only the order, so no deadlock path was found.
- The amount is computed server-side under the lock from the stored lines, never from client input. The POST takes no body.
- Migration `db/migrations/011_refunds.sql` adds three nullable columns only. Migrations 009 and 010 are already on `origin/main` (checked with `git show origin/main:db/migrations`), so the merge-order note in the earlier draft of this review and in `pr.md` is out of date and is corrected here: 011 follows 010 on main.
- The invoice read has no lock, as the spec allows: the status only moves from `open` to `paid`.
- The Origin check in `src/app.ts` runs for every POST before routing, so the new route is covered.
- Docs match the code: the Errors table lists `not_paid`, `already_refunded`, `refund_declined` and `refund_failed`; the Calls column lists the new route where the spec asks.
- No dependency change (`package.json` and `package-lock.json` unchanged in the diff). No unrelated changes found.

## Code quality

- Nit, open (not fixed): the second query in `refundReturn` (`src/returns/store.ts`) selects `r.refunded_at AS "refundedAt"`, but the refund path reads the flag from the first query and never uses this column. It is harmless and mirrors `listReturns`, so it is left as is. Resolution: open, no behaviour change.
- Nit, open (not fixed): the comment above `listReturns` in `src/returns/store.ts` says "The refund is not stored, so it is worked out again". That is now misleading: the refund amount is stored as `refund_cents` at refund time. `listReturns` still works the amount out again, as before, so the behaviour is right and only the comment is stale. Resolution: open, comment only.
- No dead code found.

## Result

No blocking findings. One nit left open.
