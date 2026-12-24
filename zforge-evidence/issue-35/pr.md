# Customer prices: price on an order (issue-35, #35)

## Why

New order lines always take the normal product price, so a customer with agreed prices on a price list is charged the wrong price unless someone corrects it by hand.

## What changed

Planned: a new line added to a draft order takes the price of the product on the order customer's price list when the product is on it, else the normal product price. Lines already on an order keep their stored price. `docs/api.md` and the "How it works" section of `README.md` describe the rule. Details are in the spec.

## How verified

Not built yet. The plan is to test the list, non-list, no-list and existing-line cases at the database layer and through `POST /api/orders/:id/lines`, and to run `bash scripts/test.sh` and `npm run build`.

## Risk and rollback

Pricing is money, so the rule has tests for each case. Lines added before the change are not touched. Rollback: revert the change to the line insert, the docs sentence and the README sentence.

## Out of scope

The invoice, changes to existing lines, quotes, discounts and tax rules.
