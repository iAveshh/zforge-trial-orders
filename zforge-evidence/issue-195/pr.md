# Sort customers by city

## Why

For a sales trip the customers of one area are needed together, and the customers page can only be read by name.

## What changed

Planned, not built yet: a City column on the customers page whose title links to the list sorted by city (ignoring letter case) and then by name. Without that choice the page stays sorted by name.

## How verified

Not built yet. Plan: tests for the city order, the name order within a city, the column and its link, the default and invalid sort values and the unchanged API, run with `bash scripts/test.sh`; then `npm run build`.

## Risk and rollback

Low: a display change with no schema or data change. Revert the pull request to roll back.

## Out of scope

The API, sorting by other columns, descending order and filtering by city.
