# Order e-mails: resend

## Why

The office cannot send an order e-mail again when a customer did not get it. This change lists the e-mails of an order on the order page and adds a resend for e-mails that were sent or failed.

## What changed

Planned, not built yet: a migration `005_resend.sql` that widens the e-mail status check to `waiting`, `sent` and `failed` (up step only); a store function and a `POST /api/emails/:id/resend` route that re-queues an e-mail; an "E-mails" section with a Resend button on the order page; `docs/api.md` updated. The sender that sets `sent` or `failed` is not in this change, and the change may land without it: until a sender exists, no e-mail gets the button.

## How verified

Not built yet. The plan is to run the store, route and order-page tests for the acceptance criteria in the spec, then the full test command, the build and the sandbox deploy.

## Risk and rollback

Medium tier: the status check is widened by one additive migration, and two routes are added. Rollback: revert the code and keep the migration file `005_resend.sql` (the wider check does no harm to the old code, which only writes `waiting`). If the old check must come back, it is a new migration with the next number, which first sets `sent` and `failed` rows to `waiting`.

## Out of scope

Changing the text of e-mails; writing the sender; changing `GET /api/emails`; editing the recipient address of a saved e-mail.
