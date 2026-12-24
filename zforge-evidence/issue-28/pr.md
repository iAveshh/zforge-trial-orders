# Returns: API (issue-28, #28)

## Why

The warehouse wants to record returns from its own tool. The return tables and rules already exist; no call writes or lists a return yet.

## What changed

Planned: a `POST /api/orders/:id/returns` call that records a return of a shipped order, checks it with the existing return rules, restocks unopened goods, and answers with the refund amount; and a `GET /api/orders/:id/returns` call that lists the returns of an order. `docs/api.md` documents both calls and the `return_not_allowed` error.

## How verified

Not built yet. The plan is to test each acceptance criterion of the spec (the 201 answer, the 409 rule refusals, the 400 input refusals, the stock change for unopened and damaged goods, the lock against concurrent returns, and the list call) and to run `bash scripts/test.sh`.

## Risk and rollback

Stock changes through a new public call; a wrong count would make stock disagree with shipments. The rule check runs after the order lock and the stock change is in the same transaction. Rollback: revert the commit; the tables already exist and nothing else reads them.

## Out of scope

Paying money back, the refund record, a returns page in the web interface, editing or cancelling a return, and exchanges.
