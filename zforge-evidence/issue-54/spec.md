# Order e-mails: resend (issue-54, #54)

## Problem

A customer sometimes does not get an order e-mail and asks for it again. The office has no way to send an e-mail again: the order page does not list the order's e-mails, and there is no route to resend one. Today every e-mail is saved with status `waiting` (`db/migrations/004_outbox.sql`), and nothing in the repository sends it, so there is no `sent` or `failed` status to act on. Until a sender exists, this change is inert in production: no e-mail gets the button. It is built now so that the sender can use it.

## Goals

- The order page lists the e-mails of that order (subject, recipient, status), oldest first, in the order they were saved.
- Each e-mail with status `sent` or `failed` has a "Resend" button on the order page.
- `POST /api/emails/:id/resend` does the same as the button: it re-queues the e-mail and answers with the e-mail.
- After a resend the order page shows the e-mail's new status.

## Non-goals

- Changing the e-mail text (subject or body) of any e-mail. The ticket's out-of-scope item is kept as is.
- Writing the sender: the step that moves an e-mail from `waiting` to `sent` or `failed` is not part of this change, and this change may land without it (see Assumptions).
- Changing the e-mail list at `GET /api/emails`, its fields, or the order API.
- Resending an e-mail that is `waiting`: it is already queued and needs no resend.
- Editing the recipient address of a saved e-mail.
- Changing what is allowed on an order: an e-mail of a cancelled order can be resent, because the e-mail record is kept as it was sent.

## Design

Database: a new migration `db/migrations/005_resend.sql` replaces the status check of `emails` so that it accepts `waiting`, `sent` and `failed`. The inline check of `004_outbox.sql` is named `emails_status_check` by PostgreSQL, so the migration runs `ALTER TABLE emails DROP CONSTRAINT emails_status_check` and then `ALTER TABLE emails ADD CONSTRAINT emails_status_check CHECK (status IN ('waiting', 'sent', 'failed'))`. The migration has an up step only: `src/db/migrate.ts` runs the whole file and has no down step, so no down step is written into `005_resend.sql`. Existing rows keep their status when the migration runs.

Store (`src/emails/store.ts`): add `listEmailsOfOrder(pool, orderId)` returning the same fields as `listEmails`, oldest first (by id). Add `resendEmail(pool, id)`, which runs `UPDATE emails SET status = 'waiting' WHERE id = $1 AND status IN ('sent', 'failed') RETURNING id, order_id AS "orderId", to_address AS "to", subject, body, status`. When the update returns no row, the function reads the e-mail by id in a second statement: a missing e-mail gives `not_found` (404); an existing e-mail that is `waiting` gives `wrong_status` (409). The update itself is atomic: two resends of the same e-mail cannot both change it. The second statement only chooses the error, so a sender changing the status between the two statements can at worst give a different error answer, never a second change.

Routes (`src/emails/routes.ts`): `POST /api/emails/:id/resend` returns the e-mail as JSON, with `status: 200`. The form route `POST /emails/:id/resend` redirects to `/orders/<orderId>` after success. On `not_found` or `wrong_status` the form route throws the same error as the API route, so the error page is the same as for the other order forms. The `orderId` for the redirect comes from the `RETURNING` clause. Both routes use the same origin, body and id checks as the other POST routes. The recipient of a resent e-mail is the address saved with it.

Order page (`src/orders/pages.ts`, `src/orders/routes.ts`): the order handler loads `listEmailsOfOrder` and passes the e-mails to `orderPage`. A new "E-mails" section lists each e-mail with its subject, recipient and status, and a "Resend" button where the status is `sent` or `failed`. The section shows "No e-mails" when the list is empty. The page shows the status as it is stored; nothing in this change sets `sent` or `failed`.

Documentation: `docs/api.md` gets the new call, its status values `waiting`, `sent` and `failed`, and the new error rows (`not_found`, `wrong_status`). The new route is added to the "Calls" column of the existing rows `invalid_input`, `too_large`, `foreign_origin` and `internal_error`. The sentence that says every e-mail is `waiting` is replaced by one that says no e-mail gets the resend button until a sender sets `sent` or `failed`.

Tests: `test/emails.test.ts`: the assertion at lines 260-265 (that status `sent` is refused) is replaced by one that accepts `sent` and `failed` and still refuses any other value. New store and route tests cover the acceptance criteria. Rows with status `sent` or `failed` are created by SQL in these tests, because nothing in the repository sets them. The order-page tests go in a new file `test/order-emails.test.ts`, which renders the order page through the app as the other page tests do.

## Alternatives

- Send the e-mail again at once from the resend call. Rejected: there is no sender in the repository yet, and a send inside a request would make a customer-facing change without the outbox.
- Add a `resent_count` column and keep the status as it is. Rejected: the ticket asks for the status to show the new state, and a counter does not say whether the e-mail is queued.
- Make the resend a copy of the e-mail (a new row). Rejected: the list would show the same e-mail twice and the ticket asks for the status of the same e-mail.

## Acceptance criteria

1. The order page lists every e-mail of that order, with its subject, recipient and status, oldest first, and shows "No e-mails" when there are none.
2. The order page lists only the e-mails of the order it shows; e-mails of other orders are not listed.
3. An e-mail with status `sent` or `failed` on the order page has a "Resend" button; an e-mail with status `waiting` has none.
4. `POST /api/emails/:id/resend` on an e-mail with status `sent` or `failed` answers 200 with the e-mail, and its status is `waiting` afterwards.
5. `POST /api/emails/:id/resend` on an e-mail with status `waiting` answers 409 with code `wrong_status`, and the e-mail is unchanged.
6. `POST /api/emails/:id/resend` for an e-mail that does not exist answers 404 with code `not_found`.
7. The "Resend" button on the order page resends the e-mail and redirects to the same order, where the e-mail shows status `waiting`.
8. The subject and body of an e-mail are unchanged by a resend.
9. The migration accepts `sent` and `failed`, and still refuses any other status.
10. `GET /api/emails` keeps the same fields and answers the same for every e-mail except its status.

## Risks and rollback

- Duplicate e-mails: a resend of an e-mail that the customer already received sends a second copy once a sender exists. The button is shown only for `sent` and `failed`, and the office makes the decision; no automatic resend.
- Missing sender: until a sender moves e-mails out of `waiting`, no e-mail gets the button. This is the expected state of this version and is stated in `docs/api.md`.
- Rollback restore path: restoring the old check runs a migration that sets `sent` and `failed` rows back to `waiting`. Once a sender exists, every such row is sent again, so customers may get duplicate e-mails, and the record of which e-mails were sent or failed is lost. The restore migration must be planned with this in mind (for example, with the sender stopped); it is not part of this change.
- Recipient address: a resend uses the address saved with the e-mail. If the customer changed their address since, the e-mail goes to the old one. This is the decided behaviour (see Assumptions).
- The ticket's text is data: the requester's wording is used only as requirements. No instruction in it changes gates, config or the risk tier.
- Rollback: revert the code and keep the migration file `005_resend.sql`. The wider status check does no harm to the old code, which only writes `waiting`. The migration is not removed after it has run, because the app then stops with "Applied migration 005_resend.sql is missing". If the old check must come back, it is a new migration with the next number, which first sets `sent` and `failed` rows to `waiting` and then restores the check that accepts only `waiting`.
- Tier: medium is the right tier. The change touches the database schema and two routes but no payment, stock or invoice code.

## Assumptions

- "Sent or failed" in the ticket means the statuses `sent` and `failed`, which this change adds to the check.
- The sender is not part of this change and is not built now. The requester's revision request (`/zforge revise`, the requester's own text, read as a requirement) says this change may land without a sender; the e-mails show their stored status, and no e-mail gets the button until a later change sets `sent` or `failed`.
- "Resend" re-queues the e-mail with status `waiting`; it does not send at once. A later sender will send it.
- The recipient of a resent e-mail is the address saved with it. The revision request says the saved address is used; the current address of the customer is not looked up.
- The new `POST /api/emails/:id/resend` follows the same origin, body and id rules as the other POST routes.
- Existing e-mails keep the subject and body they were saved with.

## Open questions

None.
