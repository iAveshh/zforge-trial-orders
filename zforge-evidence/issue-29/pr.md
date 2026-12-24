# Returns: pay the money back

## Why
Returns were paid back by hand. A return recorded its `refundCents`, but nothing paid it back and nothing recorded that it was paid. This change pays the `refundCents` of a return back through the payment provider stand-in, once, and only when the order's invoice is paid.

## What changed
- New call `POST /api/returns/:id/refund`. It takes no body, pays the return's `refundCents` back through the stand-in and answers 200 with the return, now carrying `refundedAt` (`null` until refunded).
- The refund works only when the invoice of the return's order is paid. A return is refunded once; a second call is refused.
- The amount is worked out under the return's row lock with the same rule `GET /api/orders/:id/returns` uses, and stored with the provider's reference.
- `GET /api/orders/:id/returns` shows `refundedAt` for each return. `refundCents` is unchanged.
- New migration `011_refunds.sql` adds nullable `refunded_at`, `refund_cents` and `refund_reference` to `returns`. Existing returns keep `NULL`.
- New `refund` function in the payment provider stand-in. It makes no network call and always succeeds.
- New errors: `not_paid` (409), `already_refunded` (409), `refund_declined` (409) and `refund_failed` (502). Each saves nothing and leaves `refundedAt` `null`.
- `docs/api.md` and `README.md` are updated to match.

## How verified
Automated: `bash scripts/test.sh` (type check and the full test suite) and `npm run build`. Both exit 0 in the workflow's run.

- AC1: `test/returns-refund.test.ts` - "answers 200 with the return and its refundedAt set (AC1)" - passed
- AC2: `test/returns-refund.test.ts` - "refuses a return whose invoice is open or missing, and saves nothing (AC2)" - passed
- AC3: `test/returns-refund.test.ts` - "answers 409 already_refunded to a second call, and the GET shows the refund (AC3, AC7)" - passed
- AC4: `test/returns-refund.test.ts` - "calls the provider once with the return's refundCents (AC4)" - passed
- AC5: `test/returns-refund.test.ts` - "answers 404 not_found for an unknown return and for a malformed id (AC5)" - passed
- AC6: `test/returns-refund.test.ts` - "answers 409 refund_declined and saves nothing (AC6)" and "answers 502 refund_failed and saves nothing (AC6)" - passed
- AC7: `test/returns-refund.test.ts` - "stores the amount the GET answer shows for a partial return after an earlier one (AC7)" - passed
- AC8: `test/returns-refund.test.ts` - "refunds once when two calls for one return run at the same time (AC8)" - passed

Manual checks: none. The review and security review were done by reading the diff against the default branch and the spec; a reviewer subagent gave APPROVE on the change. The review is in `review.md` and `security.md`.

Not verified:
- A real payment provider. The stand-in is the only provider here, as for payments. Its declined and failed outcomes are reached only through a test double.
- Two refund calls at the same moment over HTTP. The concurrency test runs two calls at the store level, against the database.
- The order page. It does not show the refund; that is a separate change.
- Merge order: none. Migrations 009 and 010 are already on the default branch; this migration follows them.

## Risk and rollback
Money path with a new migration. A double payment is prevented by locking the return row and checking `refunded_at` after the lock; the concurrency test covers it. The migration adds nullable columns only. The migration runner has no down step, so rollback is a new forward migration that drops the three columns; no existing data changes. The provider is called inside the lock transaction. That is harmless for the stand-in; a real provider would need the attempt recorded before the lock is released, which is a follow-up.

## Out of scope
Partial refunds, a real payment provider, card tokens, webhooks, and showing the refund on the order page.
