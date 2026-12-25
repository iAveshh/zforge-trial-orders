# Heavy orders pay 15.00 shipping (issue-100)

## Why

The carrier charges 15.00 for a parcel over 30 kg, and every order is charged the flat 7.50 shipping today, so each heavy order loses money.

## What changed

Planned: an order whose goods weigh more than 30,000 g pays 15.00 shipping; lighter orders keep 7.50. The weight comes from the product weights of the order lines. Shipping is shown on the order page, the order list and the invoice. Existing invoices keep their stored shipping. The README and API docs describe the rule, and the tests cover the boundary.

## How verified

Not built yet. The plan is to run the project tests (`bash scripts/test.sh`), the build (`npm run build`) and the pricing, order, invoice and return tests that cover acceptance criteria AC1 to AC4.

## Risk and rollback

Heavy orders cost 7.50 more each. Rollback is a revert of the change; existing invoice rows are not touched and no migration is needed.

## Out of scope

More than one weight step, packaging weight, changes to tax, product prices, returns or the invoice service.
