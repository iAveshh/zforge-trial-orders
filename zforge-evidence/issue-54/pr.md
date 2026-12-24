# Resend order e-mails from the order page

## Why

A customer sometimes does not get an order e-mail and asks for it again, and the office had no way to send one again. The order page did not list an order's e-mails, and there was no route to resend one. This change lets the office see the e-mails of an order and re-queue a sent or failed one. Nothing in the repository sets `sent` or `failed` yet, so no e-mail gets the button until a sender exists.

## What changed

- A new migration widens the e-mail status check to accept `waiting`, `sent` and `failed`. Existing rows keep their status.
- The order page has an "E-mails" section listing each e-mail of the order with its subject, recipient and status, oldest first, or "No e-mails" when there are none. A "Resend" button shows only for `sent` and `failed` e-mails.
- `POST /api/emails/:id/resend` sets a `sent` or `failed` e-mail back to `waiting` and returns it. A `waiting` e-mail is refused with 409 `wrong_status`; a missing one gives 404 `not_found`.
- The Resend button posts to `POST /emails/:id/resend`, which does the same and redirects to the order page.
- The API reference in `docs/api.md` documents the new call, the status values and the new error rows.

Resending does not send the e-mail. It only sets it to `waiting` for a later sender. The subject and body do not change, and the e-mail goes to the address saved with it.

## How verified

Tests run: `bash scripts/test.sh` (typecheck and the test suite) and `npm run build`. All passed.

- AC1: test/order-emails.test.ts - shows "No e-mails" for an order with no e-mails - passed
- AC2: test/order-emails.test.ts - lists the e-mails of this order only, oldest first, with subject, recipient and status - passed
- AC3: test/order-emails.test.ts - gives a Resend button only to sent and failed e-mails, and the button posts to the resend form - passed
- AC4: test/emails.test.ts - POST /api/emails/:id/resend - resends a sent e-mail: 200 with the e-mail, now waiting - passed
- AC5: test/emails.test.ts - POST /api/emails/:id/resend - answers 409 wrong_status for a waiting e-mail and leaves it unchanged - passed
- AC6: test/emails.test.ts - POST /api/emails/:id/resend - answers 404 not_found for an e-mail that does not exist - passed
- AC7: test/order-emails.test.ts - resends a failed e-mail from the page: it redirects to the order and shows the e-mail waiting - passed
- AC8: test/emails.test.ts - POST /api/emails/:id/resend - resends a sent e-mail: 200 with the e-mail, now waiting (the response keeps the subject and body) - passed
- AC9: test/emails.test.ts - the e-mail outbox table - stores a new e-mail as waiting and accepts sent and failed, but refuses any other status - passed
- AC10: test/emails.test.ts - GET /api/emails - returns the e-mails newest first, with exactly the documented keys - passed

Manual checks: none. The order page was not opened in a browser.

Not verified: the page's appearance in a browser, and the sender (not part of this change, so no e-mail can reach `sent` or `failed` yet).

## Risk and rollback

- Duplicate e-mails: once a sender exists, resending a `sent` e-mail sends a second copy. The office decides when to resend; nothing resends automatically.
- Rollback: revert the code and keep `db/migrations/008_resend.sql`. The old code only writes `waiting`, so the wider check does no harm. Restoring the old check later must first move `sent` and `failed` rows back to `waiting`, which would resend them once a sender exists. Plan that restore with the sender stopped.

## Out of scope

- Writing the sender that moves an e-mail from `waiting` to `sent` or `failed`.
- Changing the text of any e-mail.
- Editing the recipient address of a saved e-mail.
- Changes to `GET /api/emails` or to the order API.
