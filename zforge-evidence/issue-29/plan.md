# Plan: pay the money back (issue-29)

Spec: `zforge-evidence/issue-29/spec.md` (approved). Tier: medium. Test command: `bash scripts/test.sh` (type check, then `npm test`, then the invoice service tests). Build command: `npm run build`.

Every task starts with a failing test, then the implementation, then `bash scripts/test.sh` must pass before the commit. Each task leaves the tree green, so the tasks run in this order. Migrations 009 and 010 are missing from this branch by design (they belong to #64 and #65); the migration runner applies 011 on a database with 001 to 008, and Task 1's test run confirms it.

## Task 1: refund columns on returns (migration 011)

Covers: prerequisite for AC1, AC6 and AC7 (the stored refund and `refundedAt`).

1. Failing test: in `test/returns-migration.test.ts`, add `adds nullable refunded_at, refund_cents and refund_reference to returns`. It reads `information_schema.columns` for table `returns` and expects the three columns, each with `is_nullable = 'YES'`, and inserts a return and reads the three columns back as `NULL`.
   - Command: `bash scripts/test.sh`
   - Expected before the change: the new test fails (columns missing).
2. Implementation: create `db/migrations/011_refunds.sql`:
   `ALTER TABLE returns ADD COLUMN refunded_at timestamptz NULL, ADD COLUMN refund_cents integer NULL, ADD COLUMN refund_reference text NULL;`
   No backfill. No down step (the runner has none).
3. Command: `bash scripts/test.sh`. Expected: passes.
4. Commit message: `Add refund columns to returns (migration 011)`

## Task 2: the provider stand-in gets `refund`

Covers: AC4 (the refund goes through `refund` in `src/payments/provider.ts`; no network call of its own).

1. Failing test: create `test/returns-refund.test.ts` with `describe('refund stand-in')`. It imports `refund` from `src/payments/provider.ts` and expects `await refund(799)` to resolve to `{ status: 'succeeded', reference }` where `reference` starts with `ref_`, and two calls give different references.
   - Command: `bash scripts/test.sh`
   - Expected before the change: fails (`refund` is not exported).
2. Implementation: in `src/payments/provider.ts` add `export async function refund(amountCents: number): Promise<Charge>` returning `{ status: 'succeeded', reference: \`ref_${randomUUID()}\` }`. It ignores the amount, as `charge` ignores it, and makes no network call.
3. Command: `bash scripts/test.sh`. Expected: passes.
4. Commit message: `Add the refund stand-in to the payment provider`

## Task 3: `refundedAt` in the return answers

Covers: part of AC7 (`refundedAt` is carried; `refundCents` unchanged).

1. Failing tests in `test/returns-api.test.ts`:
   - In `records a return of one piece and answers 201 with its refund (AC1, AC2)`, add `refundedAt: null` to the exact expectation. Expected before the change: fails.
   - In `describe('return list')`, add `lists refundedAt as null for each return`: record two returns, check each list item has `refundedAt: null`. Expected before the change: fails.
2. Implementation in `src/returns/store.ts`:
   - Add `refundedAt: string | null` to `ReturnAnswer`.
   - `recordReturn` answers `refundedAt: null` for the new return.
   - `listReturns` adds `r.refunded_at` to its SQL and carries `refundedAt` (ISO string or `null`) into each answer. The `refundCents` calculation is unchanged.
3. Command: `bash scripts/test.sh`. Expected: passes (the existing list test compares POST and GET answers with `toEqual`, so both carry the key).
4. Commit message: `Carry refundedAt in return answers`

## Task 4a: `refundReturn` in the store: not found, not paid, already refunded, amount

Covers: AC2, AC3, AC5 (store part), and the stored amount equal to the GET `refundCents`.

Test setup: `shipped` is a local helper in `test/returns-api.test.ts`, not exported. Copy it into `test/returns-refund.test.ts` (same body: `newOrder`, `app.post` lines, `place`, `ship` with `SHIPMENT`, all from `test/helpers/orders.ts` and `startApp` from `test/helpers/app.ts`). For a paid invoice, create the invoice and pay it with `tok_ok` through the HTTP calls that `test/invoices.test.ts` uses, with the invoice service started by `startInvoiceService` from `test/helpers/invoice-service.ts`.

1. Failing tests in `test/returns-refund.test.ts`, calling `refundReturn(app.db.pool, returnId)` directly:
   - an open invoice gives `409 not_paid`, a missing invoice gives `409 not_paid`; nothing is saved (`refunded_at` stays `NULL`);
   - a second call on a paid return gives `409 already_refunded` and the stored values do not change;
   - an unknown return id gives `404 not_found` with a message that names the return;
   - a partial return with an earlier return on the same order: the stored `refund_cents` equals the `refundCents` that `listReturns` gives for it.
   - Command: `bash scripts/test.sh`. Expected before the change: fails (`refundReturn` is not exported).
2. Implementation in `src/returns/store.ts`: `export function refundReturn(pool, returnId, refundFn = refund)`, following spec Design steps 1 to 4 and 6:
   - `inTransaction`; first `SELECT ... FROM returns WHERE id = $1 FOR UPDATE`; no row gives `notFound('Return')`; then `lockOrder(client, row.order_id)`.
   - `refunded_at` set gives `conflict('already_refunded', ...)`.
   - Read `invoices` by `order_id`; missing or `status <> 'paid'` gives `conflict('not_paid', ...)`.
   - Amount with `returnRefundCents`, from the lines of this return and of the earlier returns, in the same query shape as `listReturns`.
   - Save with `UPDATE returns SET refunded_at = now(), refund_cents = $2, refund_reference = $3 WHERE id = $1` after the provider call of Task 4b; return the `ReturnAnswer` with `refundedAt` set.
   - Import `notFound` and `AppError` from `../http/errors.js` alongside `conflict`, and `refund` from `../payments/provider.js`. Do not change `charge`.
   - The default `refundFn` is `refund`; in 4a the success path calls it and saves.
3. Command: `bash scripts/test.sh`. Expected: passes.
4. Commit message: `Refund a return once, refusing unpaid and refunded returns`

## Task 4b: the provider seam: declined, error, called once

Covers: AC4 (the double is called once with the return's `refundCents`), AC6 (store part).

1. Failing tests in `test/returns-refund.test.ts`, passing a double as the third argument of `refundReturn`:
   - a double returning `declined` gives `409 refund_declined`; `refunded_at` stays `NULL`;
   - a double returning `error` gives `502 refund_failed`; `refunded_at` stays `NULL`;
   - a double returning `succeeded` is called exactly once with the return's `refundCents` (as `listReturns` gives it).
   - Command: `bash scripts/test.sh`. Expected before the change: fails (the codes and the call are not handled).
2. Implementation in `src/returns/store.ts`: after the amount is computed, `const result = await refundFn(amount)`; `declined` gives `conflict('refund_declined', ...)`; `error` gives `new AppError(502, 'refund_failed', ...)`; both throw before the UPDATE of Task 4a, so nothing is saved.
3. Command: `bash scripts/test.sh`. Expected: passes.
4. Commit message: `Map declined and failed refunds to 409 and 502`

## Task 4c: two simultaneous refunds refund once

Covers: AC8 (store level).

1. Failing test in `test/returns-refund.test.ts`: two `refundReturn(app.db.pool, id)` calls started together with `Promise.allSettled` on a paid return. Expect one fulfilled with `refundedAt` set and one rejected with `already_refunded`; the provider double (a counter) is called once.
   - Command: `bash scripts/test.sh`. Expected before the change: fails if the lock is missing; if the lock is already there from Task 4a, the test passes at once, and the plan says so in the commit message.
2. Implementation: none beyond the `FOR UPDATE` of the return row and the `lockOrder` of Task 4a. If the test fails, fix the lock order to match Task 4a's text.
3. Command: `bash scripts/test.sh`. Expected: passes.
4. Commit message: `Test that simultaneous refunds pay once`

## Task 5: the HTTP call `POST /api/returns/:id/refund`

Covers: AC1 (200 with the return), AC5 (404 `not_found` for unknown and malformed ids), AC7 (the GET after a refund shows `refundedAt` set and the same `refundCents`).

1. Failing tests in `test/returns-refund.test.ts` (HTTP level, `app.post` and `app.get`):
   - a paid order's return gives 200 with the return carrying `refundedAt` as an ISO string;
   - an unknown return id and a malformed id (`/api/returns/abc/refund`) both give 404 `not_found`;
   - a second POST gives 409 `already_refunded`;
   - `GET /api/orders/:id/returns` after the refund shows the same `refundCents` and a set `refundedAt`;
   - Command: `bash scripts/test.sh`. Expected before the change: fails (route missing).
2. Implementation in `src/returns/routes.ts`: add `{ method: 'POST', path: '/api/returns/:id/refund', handle: async ({ pool, id }) => ({ status: 200, json: await refundReturn(pool, id) }) }`. Parse `:id` as the other `:id` routes do (the router already gives `id`, and malformed ids are `not_found` there); check `src/http/router.ts` and do not add a parser.
3. Command: `bash scripts/test.sh`. Expected: passes.
4. Commit message: `Add POST /api/returns/:id/refund`

## Task 6: documentation

Covers: the docs part of the spec Design (no code behaviour).

1. Command before the edits: `bash scripts/test.sh` (must pass).
2. Edits:
   - `docs/api.md`, section Returns, line 120: replace "Nothing is paid back: the amount is only reported and is not stored." with a sentence saying that `POST /api/returns/:id/refund` pays the amount back once and stores it.
   - `docs/api.md`: add a section for `POST /api/returns/:id/refund` (no body; 200 with the return including `refundedAt`, `null` until refunded; the `not_paid`, `already_refunded`, `refund_declined`, `refund_failed` and `not_found` cases); add `refundedAt` to the return answer description.
   - `docs/api.md`, Errors table: add rows `not_paid` (409), `already_refunded` (409), `refund_declined` (409) and `refund_failed` (502). Add `POST /api/returns/:id/refund` to the Calls column of the rows `not_found`, `foreign_origin`, `too_large`, `invalid_input` and `internal_error`.
   - `README.md` line 52: say that a refund always succeeds at the payment stand-in (it takes no card token and always succeeds).
3. Command: `bash scripts/test.sh`. Expected: passes.
4. Commit message: `Document the refund call and its errors`

## Task 7: final check

1. Command: `npm run build`. Expected: passes.
2. Command: `bash scripts/test.sh`. Expected: passes.
3. Check that every acceptance criterion of the spec maps to a test named above (AC1 to AC8).
4. Note for the verify stage (not a task here): `pr.md` must name `not_paid`, `already_refunded`, `refund_declined` and `refund_failed`, and must state that migration 011 needs 009 and 010 to merge first.
