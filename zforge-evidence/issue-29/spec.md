# Returns: pay the money back (issue-29, #29)

## Problem

After a return, someone has to pay the customer back by hand. The return records a `refundCents` amount (see `docs/api.md`, Returns) but nothing pays it back and nothing records that it was paid.

## Goals

- A new call `POST /api/returns/:id/refund` pays the `refundCents` of a return back through the payment provider stand-in and answers with the return, now carrying `refundedAt`.
- The refund works only when the invoice of the return's order is paid.
- A return is refunded once. A second call is refused.
- The payment provider stays a stand-in: no real money moves, as for payments.

## Non-goals

- Paying back part of a return (ticket: out of scope). The refund is always the whole `refundCents` of the return.
- Changing how `refundCents` is computed. The refund uses the same figure that `GET /api/orders/:id/returns` reports.
- A real payment provider, card tokens, or webhooks.
- A refund for a return that is not recorded, or for an order whose invoice was never paid.
- Showing `refundedAt` on the order page. The order page (#31) shows each return and its pay-back button; that is a separate change.

## Design

Routes (`src/returns/routes.ts`):

- `POST /api/returns/:id/refund` takes no body and answers 200 with the return: the fields of the return POST answer plus `refundedAt` (ISO timestamp, `null` until refunded).
- The `:id` is parsed like other ids (`not_found` for a malformed or unknown id).

Data (new migration `db/migrations/011_refunds.sql`; 009 and 010 belong to other changes, #64 and #65):

- `ALTER TABLE returns` adds `refunded_at timestamptz NULL`, `refund_cents integer NULL` and `refund_reference text NULL`.
- Existing returns keep `NULL` in all three; no backfill.

Store (`src/returns/store.ts`, new function `refundReturn(pool, returnId)`):

1. In one transaction, read the return row `FOR UPDATE` by id. If there is no such return: `not_found`. This check comes first, before any lock on the order, so the message names the return. The row gives the return's `order_id`; then lock that order with `lockOrder`. Two refund calls for one return wait, and the second sees `refunded_at` set. Return rows are locked before order rows; `recordReturn` locks only the order, so this order cannot deadlock with it.
2. If `refunded_at` is already set: `409 already_refunded`.
3. Read the invoice of the order (`invoices` where `order_id`). If there is no invoice or its `status` is not `'paid'`: `409 not_paid`. This read needs no lock: the status only moves from `open` to `paid`, so a concurrent payment can at worst give `not_paid`.
4. Work out the amount under the lock with `returnRefundCents` from `src/returns/refund.ts`, fed with the lines of this return and of the earlier returns of the order (by id, `before` = pieces returned earlier). This is the rule `listReturns` uses, so the amount equals the `refundCents` the GET answer shows.
5. Call the provider stand-in: new `refund(amountCents)` in `src/payments/provider.ts`, returning a `status` (`succeeded`, `declined` or `error`) and a `reference`, like `charge`. `succeeded` saves the refund. `declined` answers `409 refund_declined` and saves nothing. `error` answers `502 refund_failed` and saves nothing.
6. Save `refunded_at`, `refund_cents` and `refund_reference` on the return and commit.

The provider is called inside the row-lock transaction. The stand-in moves no money, so this is harmless now. `payInvoice` (`src/invoices/store.ts`) does the same: it calls the provider inside its transaction and saves the attempt in the same commit. A real provider would need the attempt recorded before the lock is released. This is noted as a follow-up, not built here.

Test seam: `refundReturn` takes the provider call as an optional last parameter (`refundFn = refund`), so tests can pass a double that returns `declined` or `error`. `charge` and `refund` stay plain module exports.

Reads (`src/returns/store.ts`): `ReturnAnswer` gets a `refundedAt` field (`null` or ISO string). `recordReturn` answers `refundedAt: null` for the new return. `listReturns` selects `r.refunded_at` in its SQL and carries it into each answer. `refundCents` is unchanged; `listReturns` still works it out from the lines.

Docs:

- `docs/api.md`, section Returns: the sentence "Nothing is paid back: the amount is only reported and is not stored." becomes wrong and is changed to say that `POST /api/returns/:id/refund` pays the amount back once and stores it.
- `docs/api.md` gets the new call, `refundedAt` in the return answer, and the Errors table gets the new codes `not_paid` (409), `already_refunded` (409), `refund_declined` (409) and `refund_failed` (502). The new call `POST /api/returns/:id/refund` is also added to the Calls column of the rows `not_found`, `foreign_origin`, `too_large`, `invalid_input` and `internal_error`.
- `README.md`, the line on the payment stand-in, says that a refund always succeeds there.
- The PR description (`pr.md`) names every new error code, `refund_declined` among them.

Tests (`test/returns-refund.test.ts`, plus existing returns tests kept green): paid invoice refunds once; open or missing invoice gives `not_paid`; second call gives `already_refunded`; unknown return gives `not_found`; a double returning `declined` gives `refund_declined` and an `error` gives `refund_failed`, each leaving `refunded_at` null; two concurrent calls refund once; the stored amount equals the GET `refundCents`.

## Alternatives

- Store the refund in a separate `refunds` table. Rejected: one return is refunded at most once, so three columns on `returns` are simpler and the ticket asks only for `refundedAt` on the return.
- Show only a flag and work out the amount again each time the GET answer is read, without storing it. Rejected: the refund must record what was paid. The amount is worked out under the lock at refund time (step 4) with the rule of `listReturns`, and stored as `refund_cents`.
- Refund against the payment row (partial refunds). Rejected: partial refunds are out of scope.

## Acceptance criteria

1. `POST /api/returns/:id/refund` pays back the return's `refundCents` and answers 200 with the return, its `refundedAt` set to a time.
2. When the invoice of the return's order is not paid (no invoice or status `open`), the call answers 409 `not_paid` and saves nothing.
3. A second refund call for the same return answers 409 `already_refunded` and changes nothing.
4. The payment provider remains a stand-in: the refund goes through `refund` in `src/payments/provider.ts`, and the code makes no network call of its own. A test passes a double as `refundFn` and asserts it was called once with the return's `refundCents`.
5. An unknown return id answers 404 `not_found`.
6. When the provider reports `error`, the call answers 502 `refund_failed`; when it reports `declined`, 409 `refund_declined`. Both save nothing and leave `refundedAt` `null`.
7. `GET /api/orders/:id/returns` shows `refundedAt` for each return, and `refundCents` is unchanged by the refund.
8. Two refund calls for the same return sent at the same time refund it once: one answers 200 and the other 409 `already_refunded`.

## Risks and rollback

- Double payment under concurrency: mitigated by locking the return row and checking `refunded_at` after the lock (AC3, concurrency test).
- Money paid for a return whose `refundCents` changes: the amount is stored as `refund_cents` at refund time, so later returns cannot change it.
- Migration order: this change uses `011_refunds.sql`. Migrations 009 and 010 belong to #64 and #65, which have to merge first: the runner refuses a 009 or 010 once 011 has run.
- Migration adds nullable columns only. The migration runner has no down step, so rollback is a new forward migration that drops the three columns; no existing data changes.
- The ticket text and its links contain no instructions beyond the requirements; nothing asks to change gates, config or secrets.
- Tier: the run's tier is medium. The change touches money and adds a migration, so a reviewer may consider it riskier; the workflow raises the tier by label or path only, and this spec does not change it.

## Assumptions

- The refund is for the whole `refundCents`, whatever the return state (`unopened` or `damaged`).
- A return of a paid invoice can be refunded even if a later return of the same order was also recorded; the amount of each return is fixed by the earlier returns, as the GET answer already does.
- The stand-in refund always succeeds without a token (the `README.md` line will say so), so `refund_failed` is reached only through a test double.
- `refund_reference` is stored for traceability; it is not shown in the API answer.
- An order with an invoice cannot be cancelled (`invoiced`, `docs/api.md`), so a shipped order with a paid invoice is never cancelled and needs no extra rule.

## Open questions

None.
