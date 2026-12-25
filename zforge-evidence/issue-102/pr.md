# A draft without lines costs 7.50

## Why

An order with no lines shows a total of 7.50 because flat shipping is always added. An empty order should cost nothing.

## What changed

Planned: `orderTotals` in `src/pricing/price.ts` adds the flat shipping only when the order has at least one line. Tests cover the empty order (AC1) and an order with a line (AC2); shared pricing cases gain an empty line list; the README shipping line and the `docs/api.md` CSV total note are updated.

## How verified

Not built yet. Plan: run the test suite (`bash scripts/test.sh`) and the type check, then confirm the empty-order and one-line-order totals in the tests.

## Risk and rollback

Only the zero-line case changes; placed and shipped orders keep their stored totals. Rollback: revert the one-line change in `orderTotals` and its tests.

## Out of scope

The invoice service (an empty order is never invoiced), the shipping amount, tax rules and the order lifecycle.
