# Order e-mails: outbox

## Why

Customers call to ask whether we have their order. The application now saves the e-mail for each placed and shipped order, so the message exists and can be looked up through the API. Sending is not part of this change.

## What changed

- A migration creates the `emails` table (the outbox). Each row has the customer's address, a subject, a text body and the state `waiting`, which is the only state allowed.
- Placing an order saves one e-mail in the same transaction as the order change. Shipping an order saves one e-mail in the same transaction as the shipment and the stock change; its body names the carrier and the tracking code as stored.
- Cancelling an order and adding lines to a draft save no e-mail.
- `GET /api/emails` returns `{ "emails": [ ... ] }`, newest first, with `id`, `orderId`, `to`, `subject`, `body` and `status`. It has the same access as `GET /api/orders`.
- `docs/api.md` describes the new endpoint.

## How verified

Tests run: `bash scripts/test.sh` (type check and the full test suite) and `npm run build`. Both exit 0. The new tests are in `test/emails.test.ts`; the rest of the suite passes as well.

- AC1: test/emails.test.ts "saves one waiting e-mail to the customer in the place transaction" - passed
- AC2: test/emails.test.ts "saves one waiting e-mail with the carrier and tracking code when an order ships" - passed
- AC3: test/emails.test.ts "saves no shipped e-mail when there is not enough stock to ship", "rolls back the placing when the e-mail cannot be saved" and "rolls back the shipping, the stock and the shipment when the e-mail cannot be saved" - passed
- AC4: test/emails.test.ts "saves no e-mail when a placed order is cancelled" and "saves no e-mail when a line is added to a draft" - passed
- AC5: test/emails.test.ts "returns the e-mails newest first, with exactly the documented keys" (status 200) - passed
- AC6: test/emails.test.ts "returns the e-mails newest first, with exactly the documented keys" (key set check) - passed
- AC7: test/emails.test.ts "returns the e-mails newest first, with exactly the documented keys" (order check) - passed
- AC8: test/emails.test.ts "returns an empty list before any order is placed" - passed

Manual checks: none. The endpoint was exercised through the test application, not by starting the server by hand.

Not verified: the e-mails are not sent, by design. The endpoint was not checked against a running server outside the tests.

## Risk and rollback

Medium risk: the change touches the order transactions. If the e-mail insert fails, the order change is rolled back with it; the tests cover this for both placing and shipping.

`GET /api/emails` returns customer e-mail addresses and message text to any caller with the same access as `GET /api/orders`. This is the access the spec chose; a human reviewer should confirm it is acceptable.

Rollback: revert the change and drop the `emails` table in a follow-up migration. No existing table is changed.

## Out of scope

- Sending e-mails, retrying them, and any state other than `waiting`.
- E-mails for other events (draft created, cancelled, invoiced).
- A web page for the e-mails.
- Changes to the invoice service, pricing or delivery-date rules.
