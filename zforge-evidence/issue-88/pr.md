# Show the city in the order list

## Why

The driver plans the tour from the order list and needs the city of each order. The list shows the customer's name only.

## What changed

Planned: the `/orders` page route looks up each row's customer city from the customer list it already loads, and the page gets a `City` column after `Customer`. The shared order query, the JSON API and the CSV export are not changed. No schema change.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh` and `npm run build`, and to check on `/orders` that the `City` column shows the customer's city for each row, for admin, staff and customer views, and that the JSON and CSV outputs are unchanged.

## Risk and rollback

Low risk: one route and one page, read-only. Rollback: revert the commit; nothing is stored.

## Out of scope

The order detail page, the customer pages, the JSON API, the CSV export and sorting or filtering by city.
