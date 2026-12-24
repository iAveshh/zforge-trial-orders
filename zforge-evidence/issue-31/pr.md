# Returns: web page (issue-31, #31)

## Why
The office records returns on the order page and does not use the API. Until now a return and its refund could only be made through the API.

## What changed
Planned: the order page of a shipped order gets a Returns section that lists each return (date, pieces per line, unopened or damaged, refund amount) and a form to record a new return. Each return not yet refunded gets a Pay back button. The web routes call the same store functions as the API (`recordReturn`, `refundReturn`), so the rules and amounts match. The API is unchanged.

## How verified
Not built yet. The plan is to test the web routes against the test database: a listed return after a sent form; a refused return or refund shows its reason and saves nothing; a second pay-back press shows `already_refunded`; the existing returns API tests stay green.

## Risk and rollback
Medium tier. No migration. A double press is covered by the row locks and the `refunded_at` check. Rollback is a code revert of the order page and the web routes; the API and the data do not change.

## Out of scope
Changing or deleting a return; partial refunds; changes to the API answers; a real payment provider; refund e-mails.
