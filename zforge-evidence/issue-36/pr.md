# Customer prices: web page

## Why

The office can only change price lists and the price list of a customer through the API. This change adds pages in the browser for both.

## What changed

Planned, not built yet:

- `/price-lists` lists the price lists and adds one by name.
- `/price-lists/:id` shows every product with its normal price beside the list price, and sets a price on the list.
- The customer page chooses the price list of the customer, or none; the customers list shows the list name.
- A "Price lists" link in the navigation.

No API change, no schema change, no migration.

## How verified

Not built yet. Planned: the test command (`bash scripts/test.sh`) with tests for each page and form route, the existing API tests unchanged and passing, and `npm run build`.

## Risk and rollback

Adds routes and pages only; all values are escaped by the existing template. Reverting the commit restores the previous behaviour; no data changes.

## Out of scope

Deleting price lists, API changes, changes to how order prices are computed, and a price list select in the customers table.
