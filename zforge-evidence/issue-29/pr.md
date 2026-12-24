# Returns: pay the money back

## Why
Returns are paid back by hand today. This change pays the `refundCents` of a return back through the payment provider stand-in, once, and only when the order's invoice is paid.

## What changed
Planned, not built yet:
- `POST /api/returns/:id/refund` pays back a return and answers with it, including `refundedAt`.
- New migration adds `refunded_at`, `refund_cents` and `refund_reference` to `returns`.
- The refund goes through a new `refund` function in the payment provider stand-in.
- Errors `not_paid`, `already_refunded` and `refund_failed`; `docs/api.md` updated.

## How verified
Not built yet. The plan is to test the paid, unpaid, repeated, unknown-return and provider-error cases, and concurrent refunds, with `bash scripts/test.sh`, and to check the acceptance criteria in the spec one by one.

## Risk and rollback
Money path with a new migration. Duplicate payment is prevented by locking the return row. The migration only adds nullable columns, so rollback drops them and no existing data changes.

## Out of scope
Partial refunds, a real payment provider, and showing the refund on the order page.
