# Pay several invoices with one payment

## Why

Some customers pay all open invoices at once and often not the full sum. Today a payment only takes one whole invoice.

## What changed

Planned, not built yet:

- A new call, `POST /api/payments`, charges the card once and divides the amount over the invoices of one customer in proportion to what is open.
- Part payments are recorded; a migration drops the one-succeeded-payment-per-invoice index.
- The existing single-invoice payment charges only what is still open.
- The invoice page shows what was paid and what is open.
- The API notes and the readme are updated.

## How verified

Not built yet. The plan is to write tests first for the split, the refusals, declined and failed charges, simultaneous payments, the single-invoice call after a part payment, the invoice page and access, then run `bash scripts/test.sh`.

## Risk and rollback

This changes how money is charged and changes the database. Sending the same part payment twice charges twice while enough is open. A plain revert would not start, because the applied migration file must stay. A code-only rollback after a part payment would charge the whole total again, so fixing forward is preferred.

## Out of scope

Paying money back, a web screen for paying several invoices, payments by customer accounts, overpayment and credit, and recognising repeated requests.
