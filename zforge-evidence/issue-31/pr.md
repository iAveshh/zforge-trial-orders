# Returns: web page

## Why

The office records returns and pays them back only through the API. This change adds a returns section to the order page of a shipped order, so the office can record a return and pay it back there.

## What changed

Planned, not built yet:

- A "Returns" section on the order page of shipped orders: a list of the order's returns (date, state, pieces per line, refund amount, refund status) and a form to record a new return.
- A "Pay back" button for each return not yet refunded.
- Two web routes, `POST /orders/:id/returns` and `POST /returns/:id/refund`, that call the same store functions as the API.
- One read helper in the returns store that adds the return date to the same rows `listReturns` gives.

## How verified

Not built yet. The plan is to test the web routes against the same test database as the other page tests, covering the acceptance criteria in the spec (the form, the refusals, the pay-back button, the stock change, the Origin check, and the quantity rules), and to keep the existing API tests green with `bash scripts/test.sh`.

## Risk and rollback

Medium tier. The change touches money on a page but adds no migration and no external call. The refund goes through the same `refundReturn` as the API. Rollback is a code revert: the order page loses the section, and the API and data are unchanged.

## Out of scope

- Changing or deleting a return.
- Partial refunds.
- Any change to the API answers or to `docs/api.md`.
- A real payment provider.
- Refund e-mails.
