# Find the warehouses of a city over the API (issue-237, #237)

## Why

The driver app downloads every warehouse and picks out the city itself. The API should answer for one city instead.

## What changed

Planned: `GET /api/warehouses` accepts an optional `city` parameter. It returns only the warehouses of that city, ignoring letter case and outer spaces. Without `city`, the answer stays as it is. The API documentation describes the parameter.

## How verified

Not built yet. The plan is to add tests for the matching, the empty list and the unchanged answer without `city`, then run the project test command.

## Risk and rollback

Low risk. No stored data changes and no migration is needed. A plain revert of the commit is enough.

## Out of scope

The warehouse pages of the web app, the single-warehouse route and the route that creates a warehouse.
