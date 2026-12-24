# Search products by name or code

## Why

The catalogue has a few hundred products. On the products page a user has to scroll the whole list to find one, and the API has no way to ask for a subset.

## What changed

- `/products?q=<text>` and `GET /api/products?q=<text>` return only the products whose name or code contains the text, ignoring case. `%` and `_` are matched as ordinary characters. The text is trimmed; empty or spaces-only text returns all products.
- The text is refused with the invalid-input answer when it is longer than 200 characters or contains a NUL character, on both the page and the API.
- The products page has a search form (GET to `/products`, a `q` text input and a Search button) above the table. The box keeps the text searched for. The form works without JavaScript.
- The store query adds a `WHERE` on `strpos(lower(...))` for name and code, with the text as a bound parameter. No schema change, no index.
- The query string is passed to route handlers as a new `query` field on the request context.
- `docs/api.md` describes the `q` parameter.
- Departure from the approved plan: `src/app.ts` reads the query string by splitting on `?` and using `URLSearchParams`, not `new URL(...)` as the plan says. The code comment gives the reason: `new URL` throws on a path such as `//`, outside the request's error handling. That reason was not re-run in this stage; the test "answers a request whose path starts with two slashes" passes.

## How verified

Commands run by the workflow: `bash scripts/test.sh && npm run build` exit 0 (12 test files, 122 tests passed, typecheck and build clean; `zforge-evidence/issue-4/test-output.txt`). The 20 search tests are in `test/products-search.test.ts`.

Acceptance criteria:

- AC1: test/products-search.test.ts "matches the name", "matches the code, ignoring case" and page test "filters the table and keeps the text in the search box" - passed
- AC2: test/products-search.test.ts "returns the matches with the same shape as the full list" - passed
- AC3: test/products-search.test.ts "ignores case" (store and API) - passed
- AC4: test/products-search.test.ts "filters the table and keeps the text in the search box" (markup only; the spec's browser screenshot was not taken) - not verified
- AC5: test/products-search.test.ts "shows the search text as text, not as markup" and "shows a product name as text, not as markup" - passed
- AC6: test/products-search.test.ts "returns all products with no q or an empty q" and "returns every product for no text or empty text" - passed
- AC7: test/products-search.test.ts "matches % and _ literally" (store and API) - passed
- AC8: test/products-search.test.ts "does not match the price" (price only; stock not tested) - passed
- AC9: test/products-search.test.ts "refuses a search text that is too long or has a zero byte" (API and page) - passed
- AC10: test/products-search.test.ts "trims the text, and spaces only show all products" - passed
- AC11: test/products-search.test.ts "filters the table and keeps the text in the search box" (checks the GET form, `q` input and Search button) - passed

Not verified:

- AC4 browser screenshot of `/products?q=bolt`: no browser was run in this stage. The markup test is the evidence.
- The search form's behaviour in a real browser submission: only the markup is tested, not a submit.
- Performance at catalogue size: the tests seed six products; no timing at a few hundred products was run.
- Automated security scan: not run; the `/security-review` skill was denied by the permission mode. A manual review of the diff is in `security.md`.
- Simplify pass: run inline without its four sub-agents; its candidate cleanups are reported in `review.md` and none were applied.

## Risk and rollback

- Low risk: a read-only query path, a text-only search with a bound parameter, and an added optional field on the request context. Other callers keep the old behaviour when no search text is given.
- Rollback: revert the commit. No data, schema or configuration changes.
- Reach is as before: the application has no sign-in, so anyone who can reach the page can search (as with the rest of the application).
- Four code-review nits are open and listed in `review.md`: a literal `+` in `q` decodes to a space; the POST redirect drops the search; a duplicate import; no index.

## Out of scope

- Live search that updates the list on each key press. The ticket's "searched as it is typed" is read as literal matching (AC4 of the ticket); the search runs on submit.
- Searching by price or stock, reorder level or weight; searching customers, orders or invoices.
- Pagination, sorting, table column changes, fuzzy or accent-folding matching.
- Changing how products are added, edited or seeded.
