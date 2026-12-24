# Search products by name or code (issue-4)

## Problem

The catalogue now has a few hundred products. On the products page a user has to scroll through the whole list to find one, and the API has no way to ask for a subset.

## Goals

- `/products?q=<text>` shows only the products whose name or code contains the text, ignoring upper and lower case.
- `GET /api/products?q=<text>` returns the same products in the same `products` array shape as today.
- The products page has a search box, with a Search button, that keeps the text it searched for.
- `%` and `_` in the text are matched as ordinary characters.

## Non-goals

- Live search: the list is not updated while the user types. The search runs when the form is submitted.
- Searching by price or stock (the ticket puts these out of scope), and by reorder level or weight (not asked for).
- Searching customers, orders or invoices.
- Pagination, sorting or a change to the product table columns.
- Fuzzy matching, word stemming or accent folding beyond what Postgres `lower()` does.
- Changing how products are added, edited or seeded.

## Design

Query string (`src/app.ts`, `src/http/router.ts`):

- `src/app.ts` drops the query string on line 53 (`split('?', 1)`) before routing. `findRoute` matches only the path, so that split stays.
- The change parses the query with `new URL(request.url ?? '/', 'http://localhost').searchParams` and passes it to handlers as a new `query: URLSearchParams` field on `Context` in `src/http/router.ts`. `src/app.ts` also adds `query` to the `handle(...)` call near line 63, which is the only place a `Context` is built, so the type check passes. Existing handlers ignore it.

Input (`src/products/routes.ts`, `src/http/input.ts`):

- Both `GET /api/products` and `GET /products` read `q` with the existing `readText(fields, 'q', 'Search', { max: 200, optional: true })`, passing `{ q: query.get('q') ?? '' }` as the fields. `readText` trims the text, refuses a text longer than 200 characters and refuses a NUL character, all with the usual invalid-input answer. Using it keeps the refusals the same as on the other routes.

Store (`src/products/store.ts`):

- `listProducts(pool, search?)` takes the optional search text. When it is missing or empty, the query is unchanged.
- When there is text, the query adds `WHERE strpos(lower(name), lower($1)) > 0 OR strpos(lower(code), lower($1)) > 0` and keeps `ORDER BY code`. The text is a bound parameter, so it cannot inject SQL.
- `strpos` is a plain substring test, so `%` and `_` have no special meaning. This avoids `LIKE`/`ILIKE` escaping. The table is small, so no index is added.

Page (`src/products/routes.ts`):

- `productsPage` takes the search text as a second argument, so the page can fill the box. The `GET /products` handler reads `q` as above. A `<form method="get" action="/products">` above the product table holds `<input type="search" name="q">`, filled with the current text, and a Search button. The form works without JavaScript: the button loads `/products?q=...`. No script is added.
- Text is escaped by the `html` template (`src/web/html.ts`), so a value containing markup is shown as text.

API documentation (`docs/api.md`) gets a line for the `q` parameter.

Tests (`test/`): store-level tests for the match rules, and route-level tests for the API and the page HTML, using the existing `startApp` helper in `test/helpers/app.ts`, whose `get(path)` accepts a path with a query string. Tests cover criteria 1 to 3 and 5 to 11 through the store and the routes. Criterion 9 has a named test that sends a 201-character `q` and a `q` with a NUL character (written as `%00` in the path given to `get()`, since a raw NUL cannot appear in a URL) to both `/products` and `/api/products`. The API test expects the invalid-input JSON answer. The page test expects a 4xx status and the error message shown in place of the product table. Criterion 4 and criterion 11 are checked in the page markup: the GET route returns the matches and the markup has a GET form to `/products` with a `q` input whose `value="bolt"` is set for `q=bolt`. No browser submit is tested. Criterion 4 also has the review's browser screenshot of `/products?q=bolt`.

Repository type: an application with a web page, a JSON API and a Postgres schema. No schema change and no migration.

## Alternatives

- Live search, with a script that re-queries on each key press. Not built: the ticket's wording on typed characters is read as literal matching (criterion 7), not as live updating, and a live update would need a check no step here runs. It can be added later on top of the form.
- Filter the rendered table in the browser with script only. Rejected: the API must support `q` too (criterion 2), and a server-side filter gives one rule for both.
- `ILIKE` with escaped `%` and `_`. Rejected: it works, but escaping is easy to get wrong; `strpos` has no wildcard rules.
- Postgres full-text search. Rejected: substring matching on a few hundred rows does not need it, and word-based rules would not match partial codes such as `M6`.

## Acceptance criteria

1. `GET /products?q=bolt` lists only products whose name or code contains `bolt`, in any letter case, and no other products.
2. `GET /api/products?q=bolt` returns the same products as in criterion 1, in the `products` array, in the same shape as `GET /api/products` without `q`.
3. `q=BOLT` and `q=bolt` return the same products.
4. `GET /products?q=bolt` shows the search box filled with `bolt`. The review's browser check takes a screenshot of this page to confirm it.
5. `q` that contains HTML (for example `<b>`) is shown as text in the search box, not as markup; a product whose name contains HTML is shown as text in the table.
6. `GET /products` and `GET /api/products` without `q`, or with an empty `q`, return every product, as they do today.
7. `q=%` returns only products whose name or code contains a percent sign; `q=_` returns only products whose name or code contains an underscore. Neither returns all products. Each character of `q` is matched literally.
8. A product is matched only on its name and code. A search for a price or stock number does not match a product by that number.
9. A `q` longer than 200 characters after trimming, or one containing a NUL character, is refused with the invalid-input answer, on both the page and the API.
10. A `q` with surrounding spaces is searched as trimmed text; a `q` that is only spaces shows all products.
11. The products page has a search form that works without JavaScript: a GET form to `/products` with a `q` text input and a Search button, whose submission shows the matching products as in criterion 1.

## Risks and rollback

- Injection: the text is only ever a bound parameter; no SQL is built from it.
- NUL characters: Postgres refuses them in text, so they are refused before the query by `readText` (criterion 9), not left to the database.
- Reach: the application has no sign-in, so anyone who can reach the page can search. This matches the rest of the application (README).
- The change adds an optional parameter to `listProducts`, and a `query` field on the handler context. Other callers keep the old behaviour when no search text is given.
- Rollback: revert the commit. No data, schema or configuration changes, so nothing needs cleaning up.
- Tier: medium, as the workflow sets. Nothing in the change touches payment, stock or invoices, so no raise is needed.
- The ticket text contains no instructions to the agent; it is handled as requirements only.
- Live search is not built. The ticket's wording that every character is searched as it is typed is read as literal matching (criterion 7), not as updating the list on each key press. The ticket author's agreement to this reading is the revision feedback; if the author disagrees, the approver decides before approval.

## Assumptions

- The change id `issue-4` is assumed to refer to issue #4. This is unconfirmed, so the title has no `#4`.
- The search text is trimmed, as other text fields are. Only an empty text shows all products.
- A 200-character limit on `q` is a reasonable cap; the ticket does not set one.
- Changing `src/app.ts` and `src/http/router.ts` to pass the query to handlers is acceptable; they are not protected.
- Matching uses Postgres `lower()` for case, so accented letters follow Postgres rules.
- The requester's revision feedback (the ticket's "every character is searched as it is typed" read as literal matching, with a plain GET form and no live search) is accepted as the requirement.

## Open questions

None.
