# Send shipped orders to the old accounting system each evening

## Why

The bookkeeper types each shipped order into the old accounting system by hand.

## What changed

Planned, and blocked until the connection to the accounting system is described: the repository only has a connection to its own invoice service, which cannot reach an accounting system. The plan is an evening run that sends each shipped order once, holds any order whose outcome is unknown, and shows the last send time on the overview.

## How verified

Not built yet. The plan is tests with a stand-in for the accounting system and a controlled clock, then `bash scripts/test.sh` and `npm run build`. A check against the real system needs its description first.

## Risk and rollback

Customer and order data would leave the application, and entries in the books cannot be undone from here. To roll back, remove the connection settings or revert the change, and keep the record of what was sent.

## Out of scope

Payments, returns, refunds, a button that sends at once, and orders shipped before the start date.
