# Returns: tables and rules (issue-27)

## Why

Goods that come back have no place in the database, and no rules say which returns are allowed or what they refund. The later parts of the returns feature need both.

## What changed

Planned, not built yet:

- A new migration `db/migrations/004_returns.sql` adds the tables `returns` and `return_lines`. No existing table changes.
- Pure rules in `src/returns/` decide whether a return is allowed (shipped order, at most 30 days after shipping, valid quantities, no more pieces than shipped and not yet returned).
- Pure refund code in `src/returns/` computes the refund from the order's prices and tax rates, reusing the existing pricing functions.
- Tests for the migration, the rules and the refund.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh` and `npm run build`, and to check each acceptance criterion in the spec with a test.

## Risk and rollback

The migration only adds two tables and an index. Rollback is a later migration that drops `return_lines` and `returns`; existing migrations are not edited.

## Out of scope

The HTTP API and pages for returns, paying money back, credit notes, changes to order status, stock or shipments.
