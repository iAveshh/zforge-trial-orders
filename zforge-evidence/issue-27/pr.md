# Returns: tables and rules (issue-27)

## Why

Goods that come back have no place in the database, and no rules say which returns are allowed or what they refund. The later parts of the returns feature need both first.

## What changed

Planned, not built yet:

- A migration at the next free number after `003_invoicing.sql` adds the tables `returns` and `return_lines`.
- Pure rules in `src/returns/` decide whether a return is allowed (shipped order, at most 30 days after shipping, no more pieces than shipped and not yet returned, lines of the same order, duplicate lines counted together).
- Pure refund code in `src/returns/` computes the refund cumulatively per line, so the refunds of all returns of a line add up exactly to its net amount plus tax. Shipping is never refunded.

## How verified

Not built yet. The plan is to test the migration against the database helpers, the rules and the refund with pure tests (including the 333-cent, 2000-basis-point case where per-part rounding would be a cent off), and to run `bash scripts/test.sh` and `npm run build`.

## Risk and rollback

Low runtime risk: the migration only adds two tables and an index, and no existing data is touched. Rollback is a follow-up migration that drops `return_lines` and `returns`. The later API part must read the already-returned counts in the same transaction that writes a return.

## Out of scope

The HTTP API and pages for returns, paying money back, credit notes, invoice changes, stock and order status changes when goods come back.
