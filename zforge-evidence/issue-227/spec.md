# Order products by name (issue-227, #227)

## Problem

Customers on the phone name the product, not its code. Staff search a list sorted by code, so finding a product takes long.

## Goals

- The products page lists products by name, ignoring upper and lower case.
- The product API returns products in the same order.
- A search on the products page keeps that order.
- All other product lists keep their current code order.

## Non-goals

- Other lists keep code order, as the ticket asks. This includes the product picker on the new-order page, price lists and the reports.
- No change to product data, search rules or the fields the API returns.

## Design

The product list query is `listProducts` in `src/products/store.ts`. It gets an optional sort argument with two fixed values: `code` (the default, used by every caller today) and `name`. The `name` value sorts by `lower(name)`, then by `code`. Code is unique, so the order is always complete.

The sort text comes only from those two fixed strings. It is never built from user input. The search text stays a bound parameter.

`src/products/routes.ts`: the `GET /products` page and the `GET /api/products` route pass `name`. Their search, counts and answers stay the same.

`docs/api.md`: the `GET /api/products` entry states the name order, then code.

Tests: `test/products-search.test.ts` and the product API tests check the name order, the tie-break on equal names, and that a search keeps the order. Tests for the other callers keep checking code order.

Files: `src/products/store.ts`, `src/products/routes.ts`, `docs/api.md` and the tests. The source change is a few lines in two files.

## Alternatives

- Sort every caller by name. Rejected: the ticket keeps other lists out of scope, and the new-order picker and price lists would change unasked.
- Sort by `name` alone. Rejected: products with equal names would have no fixed order.
- Sort in the browser. Rejected: the API would still return code order, so the page and API would differ.

## Acceptance criteria

1. The products page lists products by name, ignoring upper and lower case, then by code.
2. `GET /api/products` lists products in the same order as the page.
3. A search on the products page and in the API keeps the same name order.
4. Products with equal names, or names that differ only in letter case, are ordered by code.
5. The new-order product picker, the price list pages and the reports keep code order.
6. The API answer has the same fields as before; only the order changes.

## Risks and rollback

- Risk: a caller that relied on code order changes by mistake. Mitigation: the default stays `code`, and tests check the other callers.
- Risk: the sort text could allow SQL injection. Mitigation: only two fixed strings are used, and the search stays a bound parameter.
- Rollback: revert `src/products/store.ts` and `src/products/routes.ts`. No data or migration is involved.
- The ticket asks for no change to protected files, gates or settings.

## Assumptions

- "Ignoring upper and lower case" means `lower(name)`, as the existing search already does.
- Ties on name are broken by product code, as the ticket asks.
- Only the products page and `GET /api/products` change. The ticket's "Other lists" are all other callers of the product list.

## Open questions

- Should the product picker on the new-order page also sort by name? This spec keeps code order there, as the ticket's "Other lists" implies.
