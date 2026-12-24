# Plan: Order e-mails resend (issue-54)

Tier: medium. Spec: `zforge-evidence/issue-54/spec.md` (approved).

## Decisions taken in this plan

- The migration is `db/migrations/008_resend.sql`, not `005_resend.sql` as the spec says. The PR comment from the owner gives 008 because 005 to 007 belong to other changes that land first. Every other name in the spec is unchanged.
- The migration has an up step only: no down step, because `src/db/migrate.ts` runs the whole file. Rollback is as the spec's "Risks and rollback" section says.
- No sender is built. Nothing sets `sent` or `failed` except the SQL in tests.

## Commands

- Install: `bash scripts/install.sh`
- Test: `bash scripts/test.sh` (type check, then all tests, then the invoice service tests)
- Build: `npm run build`

The tests read the database address from `ZFORGE_DB_URL` (set by the environment; never hard-code it).

## Tasks

### Task 1: Migration 008 accepts `sent` and `failed`

Files: `db/migrations/008_resend.sql` (new), `test/emails.test.ts` (edit lines 260-265).

1. Failing test: in `test/emails.test.ts`, replace the assertion that refuses `sent` with two checks. Inserting `sent` and `failed` succeeds, and inserting `bogus` is refused with `/check constraint/`. Run `bash scripts/test.sh`. Expected: the new test fails, because `sent` is still refused.
2. Create `db/migrations/008_resend.sql`:
   ```sql
   -- Resend: an e-mail may be sent or failed as well as waiting. Only up: the runner has no down step.
   ALTER TABLE emails DROP CONSTRAINT emails_status_check;
   ALTER TABLE emails ADD CONSTRAINT emails_status_check CHECK (status IN ('waiting', 'sent', 'failed'));
   ```
3. Run `bash scripts/test.sh`. Expected: passes.
4. Commit: `Allow sent and failed e-mail status (issue-54)`

### Task 2: Store functions

Files: `src/emails/store.ts`, `test/emails.test.ts`.

1. Failing tests (add to `test/emails.test.ts`, using `createTestDatabase` and `insertOrder` as the file already does):
   - `listEmailsOfOrder` returns only the e-mails of the given order, oldest first, with fields `id`, `orderId`, `to`, `subject`, `body`, `status`.
   - `resendEmail` on a `sent` e-mail and on a `failed` e-mail sets status `waiting` and returns the row with `orderId`, `to`, `subject`, `body`, `status`; subject and body are unchanged.
   - `resendEmail` on a `waiting` e-mail leaves it unchanged and reports `wrong_status`.
   - `resendEmail` on a missing id reports `not_found`.
   - Rows with status `sent` or `failed` are created by SQL in the test (`INSERT ... status`), not by the app.
   Run `bash scripts/test.sh`. Expected: the new tests fail, because the functions do not exist.
2. In `src/emails/store.ts`:
   - `listEmailsOfOrder(pool, orderId)`: `SELECT id, order_id AS "orderId", to_address AS "to", subject, body, status FROM emails WHERE order_id = $1 ORDER BY id`.
   - `resendEmail(pool, id)`: run `UPDATE emails SET status = 'waiting' WHERE id = $1 AND status IN ('sent', 'failed') RETURNING id, order_id AS "orderId", to_address AS "to", subject, body, status`. If it returns no row, read the e-mail by id in a second statement. A missing e-mail throws `notFound('E-mail')`. An existing one (necessarily `waiting`) throws `conflict('wrong_status', 'E-mail is waiting and needs no resend')` from `src/http/errors.ts` (409).
3. Run `bash scripts/test.sh`. Expected: passes.
4. Commit: `E-mail store: list by order and resend (issue-54)`

### Task 3: API route `POST /api/emails/:id/resend`

Files: `src/emails/routes.ts`, `test/emails.test.ts`.

1. Failing tests: a `POST /api/emails/:id/resend` on a `sent` e-mail answers 200 with the e-mail and status `waiting`; on a `waiting` e-mail answers 409 `wrong_status`, and the row is unchanged; on a missing id answers 404 `not_found`; a foreign `Origin` answers 403 `foreign_origin`; an id of `0` answers 404 `not_found`. Run `bash scripts/test.sh`. Expected: fails.
2. In `src/emails/routes.ts`, add the route with the same id and origin checks as the other POST routes (read `src/orders/routes.ts` and `src/http/router.ts` for how `id` and origin are checked; do not copy a check that is not there). Handler: `async ({ pool, id }) => ({ json: await resendEmail(pool, id) })`.
3. Run `bash scripts/test.sh`. Expected: passes.
4. Commit: `Resend API for e-mails (issue-54)`

### Task 4: Form route `POST /emails/:id/resend`

Files: `src/emails/routes.ts`, `test/emails.test.ts`.

1. Failing test: a form `POST /emails/:id/resend` on a `failed` e-mail redirects to `/orders/<orderId>` and the e-mail is `waiting`; on a `waiting` e-mail the answer is the same error page as the API route (409, `wrong_status`). Run `bash scripts/test.sh`. Expected: fails.
2. Add the form route next to the API route. Run the store call, then return `{ redirect: '/orders/' + row.orderId }`. The `orderId` comes from the `RETURNING` clause (the store call returns the row). Errors are thrown exactly as in the API route.
3. Run `bash scripts/test.sh`. Expected: passes.
4. Commit: `Resend form for e-mails (issue-54)`

### Task 5: Order page lists e-mails with Resend buttons

Files: `src/orders/routes.ts`, `src/orders/pages.ts`, `test/order-emails.test.ts` (new).

1. Failing tests in `test/order-emails.test.ts`, rendering the order page through the app as the other page tests do:
   - an order with no e-mails shows "No e-mails";
   - an order's e-mails appear oldest first, with subject, recipient and status; e-mails of another order do not appear;
   - a `sent` or `failed` e-mail has a "Resend" button whose form posts to `/emails/<id>/resend`; a `waiting` e-mail has none;
   - end to end: a `failed` e-mail's form resend (`POST /emails/<id>/resend`) redirects to the order, and the order page then shows that e-mail with status `waiting` and no Resend button.
   Run `bash scripts/test.sh`. Expected: fails.
2. In `src/orders/routes.ts`, the `GET /orders/:id` handler also calls `listEmailsOfOrder(pool, id)` and passes the list to `orderPage`.
3. In `src/orders/pages.ts`, `orderPage` takes the e-mails as a new last parameter. Add an "E-mails" section (a heading and a table: subject, recipient, status, and a "Resend" button where status is `sent` or `failed`). Show "No e-mails" when the list is empty. The button is a form `method="post"` to `/emails/<id>/resend` with a single `<button>Resend</button>`, the same shape as the existing `actions` buttons. Use the existing `html` escaping for all values. Find every caller of `orderPage` with the search tool and update it.
4. Run `bash scripts/test.sh`. Expected: passes.
5. Commit: `Order page lists e-mails and resend (issue-54)`

### Task 6: API documentation

Files: `docs/api.md`.

1. Replace the sentence that begins "`status` is `"waiting"` for every e-mail in this version" (in the `GET /api/emails` paragraph) with the status values `waiting`, `sent` and `failed`, and the note that no e-mail gets the resend button until a sender sets `sent` or `failed`.
2. Add a section for `POST /api/emails/:id/resend`: 200 with the e-mail; `waiting` cannot be resent (409 `wrong_status`); a missing id is 404 `not_found`.
3. Add the new route to the "Calls" column of the existing rows `invalid_input`, `too_large`, `foreign_origin` and `internal_error`, and add the rows `wrong_status` (409) and, in the not-found row, `POST /api/emails/:id/resend (e-mail)`.
4. Run `bash scripts/test.sh`. Expected: passes (docs have no test, so this checks nothing else broke).
5. Commit: `Document e-mail resend (issue-54)`

### Task 7: Build

1. Run `npm run build`. Expected: passes.
2. Run `bash scripts/test.sh`. Expected: passes.

## Acceptance criteria map

- AC1, AC2 (list, oldest first, "No e-mails", only this order): Task 2 (store), Task 5 (page tests).
- AC3 (Resend only for `sent`/`failed`): Task 5.
- AC4 (API 200, status `waiting`): Task 3.
- AC5 (API 409 `wrong_status`, row unchanged): Tasks 2 and 3.
- AC6 (API 404 `not_found`): Tasks 2 and 3.
- AC7 (button resends and redirects, shows `waiting`): Task 4 and Task 5.
- AC8 (subject and body unchanged): Task 2.
- AC9 (migration accepts `sent`/`failed`, refuses others): Task 1.
- AC10 (`GET /api/emails` unchanged): no task changes `listEmails`; Task 2 adds a new function only. Covered by the existing emails tests.
