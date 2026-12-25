# Save where an order came from (issue-98)

## Why

The shop does not know how many orders come by phone, by e-mail or through the web. Each order needs a source so that this can be counted.

## What changed

Planned, not built yet:

- A migration adds `orders.source`, with the values `phone`, `email` or `web` and the default `phone`.
- `POST /api/orders` and the new-order form accept `source`. Without it the source is `phone`; any other value gives 400 `invalid_input`.
- The order in the API and the order page show the source.
- `docs/api.md` documents the field.

## How verified

Not built yet. The plan is to test the default, each valid value and a refused value through the API and the form, to check that an order from before the migration reads `phone`, and to run `bash scripts/test.sh` and `npm run build`.

## Risk and rollback

The change adds one column with a default and changes the order-creation input. Clients that do not send `source` keep working. Rollback: revert the code; the column can stay in place.

## Out of scope

- A report or count of orders by source.
- Changing the source of an existing order.
- Any change to the CSV export of orders.
