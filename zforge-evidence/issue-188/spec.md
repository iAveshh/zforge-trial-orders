# Show the number of products (issue-188, #188)

## Problem
The products page lists the products but does not say how many there are, so nobody knows the number without counting rows.

## Goals
- The products page says how many products there are.
- When a search is active, it says how many were found out of how many there are.

## Non-goals
- The overview page (the ticket excludes it; it keeps its own product count).
- The JSON API (`GET /api/products` keeps its response shape).
- Counts on any other page, paging, or filters other than the existing search.

## Design
`GET /products` renders one paragraph between the search form and the table. The sentence is the whole text of that paragraph. It is plain text, read in page order by a screen reader, and holds only numbers and fixed words. There is no API or contract change, and the route keeps its access rules.

- No search (`q` absent, empty or only spaces): `N products`, or `1 product` when N is 1. An empty catalogue reads `0 products`.
- With a search: `F of N products`, where F is the number of rows in the table and N the number of all products. The noun agrees with N, so `1 of 6 products` and, with a single product, `1 of 1 product` or `0 of 1 product`. The form is the same when nothing matches (`0 of 6 products`) and when everything matches (`6 of 6 products`).

F is the length of the list the page already reads. N is the same length when there is no search. With a search, N comes from a small count of the `products` table, added to `src/products/store.ts`; the page does not load the whole product list just to count it. The list is read first and the total after it, so a product added in between can only raise N and the page never shows F greater than N. The route in `src/products/routes.ts` passes both numbers to the page. No schema change, migration, dependency or configuration change. The wording with a singular form follows the warehouses and price lists pages.

The add-product form stays on the same page and needs no change: after adding a product the redirect to `/products` shows the new number.

## Alternatives
- Call `listProducts` a second time without a search to get N: no new function, but it reads every product with its stock and reserved sums only to count them.
- Return the total from the list query (a window count): it gives no total when the search matches nothing, and it changes the query the API also uses.
- Count the rows in the browser: the app renders its pages on the server, and the total would still be missing with a search.

## Acceptance criteria
1. Without a search, `/products` with six products has a paragraph whose whole text is `6 products`, after the search form and before the table.
2. With a search that matches two of six products, that paragraph is exactly `2 of 6 products`, and the table has those two rows.
3. A search that matches nothing among six products gives a paragraph that is exactly `0 of 6 products`.
4. With exactly one product and no search, the paragraph is exactly `1 product`; with a search that matches it, exactly `1 of 1 product`.
5. With no products and no search, the paragraph is exactly `0 products`.
6. With a `q` that is empty or only spaces and six products, the paragraph is exactly `6 products`.
7. The overview page and the response of `GET /api/products` are unchanged.

## Risks and rollback
Low risk: a read-only change to one server-rendered page. With a search, the list and the total are read by two queries, the list first, so a product added between them can raise the total above what the list reflects until the page is reloaded; this is acceptable for an informational sentence. Rollback is reverting the change; no data is affected.

## Assumptions
- "Above the table" means below the search form and directly above the table.
- With a search, the noun agrees with the total, not with the number found.
- A search that finds every product still uses the `F of N` form.

## Open questions
None.
