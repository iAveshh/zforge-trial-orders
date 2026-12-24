# Import price list prices from CSV (issue-37)

## Why

A large price list has about 400 prices, and typing them one by one is slow. A list should be fillable from a file in one request.

## What changed

Planned, not built yet:

- New route `POST /api/price-lists/:id/import` taking `{ "csv": "<text>" }`, with a header line `code,price` and one line per product.
- A product code may be written in double quotes to contain a comma, as spreadsheet exports write it.
- All lines are checked before anything is written; a bad line gives 400 with its line number and nothing is saved. Valid imports run in one transaction and answer `{ "imported": n }`.
- Prices not in the file stay as they are.
- `docs/api.md` documents the route; unit and API tests cover the acceptance criteria.

## How verified

Not built yet. Plan: `bash scripts/test.sh` with the parser unit tests and the API tests for AC1 to AC8 in the spec, plus `npm run build`.

## Risk and rollback

Medium tier. The change adds one route and one module, with no migration. Reverting the commit removes the route; prices already imported stay as any price change does.

## Out of scope

Uploading the file through a web page, removing prices, and importing customers, products or price lists.
