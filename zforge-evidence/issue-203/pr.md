# Show how many pieces an invoice covers

## Why
Checking a parcel against its invoice means adding up the quantities by hand.

## What changed
Planned: the invoice page shows the sum of the quantities above its table of products (`1 piece`, `12 pieces`), for staff and for the customer who owns the invoice.

## How verified
Not built yet. Plan: page tests for a sum of several lines, a sum of one and a customer's own view, matching the whole paragraph and its place before the table, then `bash scripts/test.sh` and `npm run build`.

## Risk and rollback
A read-only addition to one page. Revert the commit to roll back.

## Out of scope
The printable invoice, the order page and the API.
