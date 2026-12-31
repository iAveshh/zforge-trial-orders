# Find the warehouses of a city over the API

## Why

The driver app downloads every warehouse and picks out the city itself. The API should answer for one city instead.

## What changed

Planned: `GET /api/warehouses` accepts an optional `city` parameter. It returns only the warehouses of that city, ignoring letter case and outer spaces. A blank `city` returns every warehouse, as before. Without `city`, the answer stays as it is. The API documentation describes the parameter.

## How verified

Not built yet. The plan is to add tests for the matching, the empty list, the blank `city` and the unchanged answer without `city`, then run the project test command. Drivers also confirm on their tablets that they can read the list; a person makes that check, and no test covers it.

## Risk and rollback

Low risk. No stored data changes and no migration is needed. A plain revert of the commit is enough.

## Out of scope

The warehouse pages of the web app, the single-warehouse route and the route that creates a warehouse.
