# Show the delivery address on the invoice page

## Why

The invoice page shows only the customer's name, so checking where the goods go means opening the customers page.

## What changed

Planned: the invoice page shows the customer's address below the name, one part per line, the same lines as the printed invoice. An empty second address line is left out.

## How verified

Not built yet. Plan: page tests with and without a second address line and with characters that need escaping, then the full test script and the build.

## Risk and rollback

Small display change with no migration or API change. The page shows the customer's current address. Revert the commit to roll back.

## Out of scope

The printed invoice, the invoice service, and a separate or stored delivery address.
