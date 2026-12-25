# Show a short code next to each customer

## Why

Staff shorten customer names in their lists (for example HH for Harbour Hardware), but the customers page does not show those codes.

## What changed

Planned: the customers page gets a `Short` column after `Name`, filled with the existing `shortCode` helper for each customer's name. No schema, API or data change.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh` and `npm run build`, and to check the page test for the `Short` column and the `HH` example for "Harbour Hardware".

## Risk and rollback

Low risk: a presentation-only change in one page. Rollback is reverting the commit that adds the column.

## Out of scope

Showing the code on other pages or in the API, storing codes per customer, and changing `shortCode`.
