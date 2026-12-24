# Search products by name or code (issue-4)

## Why

The catalogue has a few hundred products and the products page only lists them all. Users scroll to find one. A search by name or code, on the page and in the API, fixes this.

## What changed

Planned, not built yet:

- The product store takes an optional search text and matches name and code, ignoring case, with plain substring matching, so `%` and `_` are literal.
- `GET /products` and `GET /api/products` accept `q`, read with the existing text check. The app passes the parsed query string to handlers.
- The products page gets a search box. A GET form searches without JavaScript. A small script also searches as each character is typed and updates the list in place. The live search has no automated check; the review returns it as `unverified` until a person decides.
- `docs/api.md` documents `q`, and tests cover the match rules, the API and the page markup.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh` with new tests for the API and the page markup, covering the criteria in the spec. The live search (spec criterion 12) has no automated test and is not run by the test command.

## Risk and rollback

Read-only change: one new optional parameter and one query field on the handler context. No schema or data change. Roll back by reverting the commit.

## Out of scope

Searching by price, stock, reorder level or weight; searching customers, orders or invoices; pagination; sorting.
