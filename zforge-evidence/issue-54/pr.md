# Order e-mails: resend

## Why

When a customer does not get an order e-mail, the office has no way to send it again: the order page does not list the order's e-mails, and there is no route to resend one. This change lists each order's e-mails on the order page and lets the office re-queue an e-mail that was sent or failed.

## What changed

- A new migration `db/migrations/008_resend.sql` (up step only) widens the e-mail status check to `waiting`, `sent` and `failed`. It is numbered 008, not 005 as the spec first said, because 005 to 007 belong to other changes that land first (see plan.md).
- The store lists the e-mails of one order, oldest first, and re-queues a `sent` or `failed` e-mail. A `waiting` e-mail is refused with 409 `wrong_status`, and a missing one with 404 `not_found`. The subject and body do not change.
- `POST /api/emails/:id/resend` returns the e-mail. The form route `POST /emails/:id/resend` redirects to the order.
- The order page has an "E-mails" section with each e-mail's subject, recipient and status, and a Resend button for `sent` and `failed` e-mails. It shows "No e-mails" when the order has none.
- `docs/api.md` describes the new call, its statuses and its error rows.

No sender is part of this change. Nothing in this version sets `sent` or `failed`, so no e-mail gets the Resend button until a later change adds a sender.

## How verified

- The full test command (typecheck and the test suite) passed, and the build passed.
- Automated tests, one per acceptance criterion:
- AC1: `test/order-emails.test.ts` "shows \"No e-mails\" for an order with no e-mails" and "lists the e-mails of this order only, oldest first, with subject, recipient and status" - passed
- AC2: `test/order-emails.test.ts` "lists the e-mails of this order only, oldest first, with subject, recipient and status" - passed
- AC3: `test/order-emails.test.ts` "gives a Resend button only to sent and failed e-mails, and the button posts to the resend form" - passed
- AC4: `test/emails.test.ts` "resends a sent e-mail: 200 with the e-mail, now waiting" and "resends a failed e-mail" - passed
- AC5: `test/emails.test.ts` "answers 409 wrong_status for a waiting e-mail and leaves it unchanged" - passed
- AC6: `test/emails.test.ts` "answers 404 not_found for an e-mail that does not exist" - passed
- AC7: `test/order-emails.test.ts` "resends a failed e-mail from the page: it redirects to the order and shows the e-mail waiting" - passed
- AC8: `test/emails.test.ts` "resends a sent e-mail: 200 with the e-mail, now waiting" (the subject and body are checked in the same response) - passed
- AC9: `test/emails.test.ts` "stores a new e-mail as waiting and accepts sent and failed, but refuses any other status" - passed
- AC10: `test/emails.test.ts` "returns the e-mails newest first, with exactly the documented keys" - passed
- Review and security review were done by reading the diff. Both are recorded as evidence. The reviewer's pre-done checkpoint is recorded.

Not verified:
- The page was not checked in a real browser; its markup is covered by the order-page tests only.
- The deployed sandbox was not checked here; the deploy stage does that.
- The sender that moves e-mails to `sent` or `failed` does not exist yet, so the Resend button is not seen in production until it does.

## Risk and rollback

Medium tier. The change widens the e-mail status check by one additive migration and adds two routes. It touches no payment, stock or invoice code.

- Duplicate e-mails: once a sender exists, resending a `sent` e-mail sends a second copy. The button appears only for `sent` and `failed`, and an office member decides each resend. Nothing resends automatically.
- Rollback: revert the code and keep `008_resend.sql`. The wider check does no harm to the old code, which only writes `waiting`. A later restore of the old check is a new migration that first sets `sent` and `failed` rows back to `waiting`. Plan that with the sender stopped, because every such row would be sent again.
- A resend uses the address saved with the e-mail, not the customer's current address.

## Out of scope

- Changing the text (subject or body) of any e-mail.
- Writing the sender that sets `sent` or `failed`.
- Changing `GET /api/emails`, its fields, or the order API.
- Resending a `waiting` e-mail, which is already queued.
- Editing the recipient address of a saved e-mail.
