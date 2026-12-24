# Order e-mails: resend

## Why

The office cannot send an order e-mail again when a customer did not get it. This change lists the e-mails of an order on the order page and adds a resend for e-mails that were sent or failed.

## What changed

Planned, not built yet: a migration that adds the statuses `sent` and `failed` to the e-mail table; a store function and a `POST /api/emails/:id/resend` route that re-queues an e-mail; an "E-mails" section with a Resend button on the order page; `docs/api.md` updated. The sender that sets `sent` or `failed` is not in this change.

## How verified

Not built yet. The plan is to run the store, route and order-page tests for the acceptance criteria in the spec, then the full test command, the build and the sandbox deploy.

## Risk and rollback

Medium tier: schema widened by one additive migration, and two routes. Rollback: revert the commit; rows with `sent` or `failed` must be set back to `waiting` before the old check is restored.

## Out of scope

Changing the text of e-mails; writing the sender; changing `GET /api/emails`; editing the recipient address of a saved e-mail.
