# Refuse an order line with a quantity of zero or less

## Why

An order line accepted a quantity of zero or less, so a line of -5 lowered the order total. Quantity is now read with a minimum of 1 in the input layer, so the API and the order form both refuse such lines.

## What changed

Planned: add `min: 1` to the quantity read in `src/orders/input.ts`, add tests for zero and negative quantities through the API and the form, and add a test that a quantity of 1 still works.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh` and `npm run build`, and to check the new API and form cases against the acceptance criteria in the spec.

## Risk and rollback

A client that sends 0 to add no line will now get 400. Rollback is a revert of the one-line change and the added tests; no data is migrated.

## Out of scope

Lines that are already saved, the upper quantity limit, stock checks, pricing and the invoice service.
