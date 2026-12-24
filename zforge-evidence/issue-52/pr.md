# Order e-mails: outbox

## Why

Customers call to ask whether we have their order. The application should save the e-mail for each placed and shipped order, so the message exists and can be looked up through the API. Sending is not part of this change.

## What changed

Planned, not built yet:

- A migration creates an `emails` table (outbox) with state `waiting`.
- Placing and shipping an order each save one e-mail in the same transaction as the order change (AC1 to AC3).
- `GET /api/emails` returns the saved e-mails, newest first (AC5 to AC8).

## How verified

Not built yet. The plan is to run the tests, which cover the saved e-mails after placing and shipping, the rollback when shipping fails, the response shape and the order of the list, and to check the endpoint against the running application.

## Risk and rollback

Medium risk: the change touches the order transactions. Rollback is a revert of the commit plus a follow-up migration that drops the `emails` table. No existing table is changed.

## Out of scope

- Sending e-mails and any state other than `waiting`.
- E-mails for other events, and a web page for the e-mails.
