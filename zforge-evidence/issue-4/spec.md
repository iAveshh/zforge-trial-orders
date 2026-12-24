# Search products by name or code (issue-4)

## Problem

The catalogue now has a few hundred products. On the products page a user has to scroll through the whole list to find one, and the API has no way to ask for a subset.

## Goals

- `/products?q=<text>` shows only the products whose name or code contains the text, ignoring upper and lower case.
- `GET /api/products?q=<text>` returns the same products in the same `products` array shape as today.
- The products page has a search box that keeps the text it searched for.
- Every character typed into the search box is searched as it is typed, and the product list updates in place without a page reload.
- `%` and `_` in the text are matched as ordinary characters.

## Non-goals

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

- A `<form method="get" action="/products">` above the product table holds `<input type="search" name="q">`, filled with the current text, and a Search button. Without JavaScript this form is the whole search: the button loads `/products?q=...`.
- A small inline script enhances the form. On each `input` event in the box it:
  1. aborts any request still in flight (`AbortController`), so only the newest search can update the page;
  2. fetches `/products?q=<text typed so far>` (the text is put in with `URLSearchParams`);
  3. parses the response with `DOMParser`. If the response has an `#results` element, it replaces the page's `#results` with it; if not (for example the error page for a refused `q`), it leaves the current list in place and shows no message. A refused text therefore leaves the last valid list on the screen while typing;
  4. calls `history.replaceState` with the new URL.
  The product table is wrapped in an element with `id="results"`. The search box is not replaced, so it keeps focus and the caret.
- Text is escaped by the `html` template (`src/web/html.ts`), so a value containing markup is shown as text.

API documentation (`docs/api.md`) gets a line for the `q` parameter.

Tests (`test/`): store-level tests for the match rules, and route-level tests for the API and the page HTML, using the existing `startApp` helper in `test/helpers/app.ts`, whose `get(path)` accepts a path with a query string. Tests cover criteria 1 to 3, 5 to 10, through the store and the routes. A named test for criterion 9 sends a 201-character `q` and a `q` with a NUL character (written as `%00` in the path given to `get()`, since a raw NUL cannot appear in a URL) to both `/products` and `/api/products`. The API test expects the invalid-input JSON answer. The page test expects a 4xx status and the error message shown in place of the product table. For criterion 4 and criterion 11 the tests check only the page markup: the GET route returns the matches and the markup has a GET form to `/products` with a `q` input whose `value="bolt"` is set for `q=bolt`. No browser submit is tested. Criterion 4 also has the review's browser screenshot of `/products?q=bolt`; criterion 11 has no screenshot or other check. Criterion 12 has no automated test; the script's behaviour is not run by the test command.

Repository type: an application with a web page, a JSON API and a Postgres schema. No schema change and no migration.

## Alternatives

- Submit-only search, with no script. This is the fallback if the approver drops criterion 12; criteria 1 to 11 still hold.
- Filter the rendered table in the browser with script only. Rejected: the API must support `q` too (criterion 2), and a server-side filter gives one rule for both.
- Submit the whole form on each keystroke with a full page reload. Rejected: each reload loses focus and the caret, and overlapping reloads race.
- `ILIKE` with escaped `%` and `_`. Rejected: it works, but escaping is easy to get wrong; `strpos` has no wildcard rules.
- Postgres full-text search. Rejected: substring matching on a few hundred rows does not need it, and word-based rules would not match partial codes such as `M6`.

## Acceptance criteria

1. `GET /products?q=bolt` lists only products whose name or code contains `bolt`, in any letter case, and no other products.
2. `GET /api/products?q=bolt` returns the same products as in criterion 1, in the `products` array, in the same shape as `GET /api/products` without `q`.
3. `q=BOLT` and `q=bolt` return the same products.
4. `GET /products?q=bolt` shows the search box filled with `bolt`. The review's browser check takes a screenshot of this page to confirm it.
5. `q` that contains HTML (for example `<b>`) is shown as text in the search box, not as markup; a product whose name contains HTML is shown as text in the table.
6. `GET /products` and `GET /api/products` without `q`, or with an empty `q`, return every product, as they do today.
7. `q=%` returns only products whose name or code contains a percent sign; `q=_` returns only products whose name or code contains an underscore. Neither returns all products.
8. A product is matched only on its name and code. A search for a price or stock number does not match a product by that number.
9. A `q` longer than 200 characters after trimming, or one containing a NUL character, is refused with the invalid-input answer, on both the page and the API.
10. A `q` with surrounding spaces is searched as trimmed text; a `q` that is only spaces shows all products.
11. The products page has a search form that works without JavaScript: a GET form to `/products` with a `q` text input, whose submission shows the matching products as in criterion 1.
12. Every character typed in the search box is searched as it is typed: the product list is updated to match the text typed so far, including `%` and `_`, without a page reload, and the search box keeps its focus and caret position. No automated check in this pipeline covers this; the review returns it as `unverified` until a person decides.

## Risks and rollback

- Injection: the text is only ever a bound parameter; no SQL is built from it.
- NUL characters: Postgres refuses them in text, so they are refused before the query by `readText` (criterion 9), not left to the database.
- Script failure: if the script fails, the form in criterion 11 still searches.
- Dropping criterion 12 would change a requirement the ticket states; that needs the ticket author's agreement as well as the approver's.
- Live search (criterion 12) is not checked by any automated step here, so its correctness depends on a person's check.
- Reach: the application has no sign-in, so anyone who can reach the page can search. This matches the rest of the application (README).
- The change adds an optional parameter to `listProducts`, and a `query` field on the handler context. Other callers keep the old behaviour when no search text is given.
- Rollback: revert the commit. No data, schema or configuration changes, so nothing needs cleaning up.
- Tier: medium, as the workflow sets. Nothing in the change touches payment, stock or invoices, so no raise is needed.
- The ticket text contains no instructions to the agent; it is handled as requirements only.

## Assumptions

- The change id `issue-4` is assumed to refer to issue #4. This is unconfirmed, so the title has no `#4`.
- The search text is trimmed, as other text fields are. Only an empty text shows all products.
- A 200-character limit on `q` is a reasonable cap; the ticket does not set one.
- Changing `src/app.ts` and `src/http/router.ts` to pass the query to handlers is acceptable; they are not protected.
- Matching uses Postgres `lower()` for case, so accented letters follow Postgres rules.

## Open questions

- Should the approver keep live search (criterion 12, which stays `unverified` until a person decides), or accept submit-only search and drop criterion 12? Live search is what the ticket asks for; submit-only avoids a check that no step runs.
