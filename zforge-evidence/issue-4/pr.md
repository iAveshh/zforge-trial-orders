# Search products by name or code (issue-4)

## Why

The products page has a few hundred products and no way to find one without scrolling the whole list. The API has no way to ask for a subset either.

## What changed

Planned, not built yet:

- `/products?q=<text>` and `GET /api/products?q=<text>` return the products whose name or code contains the text, ignoring case. `%` and `_` are matched literally.
- The products page gets a GET search form with a `q` box and a Search button. The box keeps the text searched for. No script; the search runs on submit.
- `q` is trimmed, refused above 200 characters or with a NUL character, and an empty `q` shows all products.

## How verified

Not built yet. The plan: store and route tests for the match rules, the refusals and the form markup, run with `bash scripts/test.sh`; a browser check of `/products?q=bolt` with a screenshot.

## Risk and rollback

Low surface: one optional query parameter, bound as a SQL parameter. No schema, data or configuration change. Rollback by reverting the commit.

## Out of scope

- Live search while typing.
- Searching by price, stock, reorder level or weight.
- Pagination, sorting, and any change to how products are added, edited or seeded.
