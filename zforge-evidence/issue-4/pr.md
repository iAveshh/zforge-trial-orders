# Search products by name or code

## Why

The catalogue has a few hundred products. On the products page a user has to scroll the whole list to find one, and the API has no way to ask for a subset.

## What changed

- `/products?q=<text>` and `GET /api/products?q=<text>` return only the products whose name or code contains the text, ignoring case. `%` and `_` are matched as ordinary characters. The text is trimmed; empty or spaces-only text returns all products.
- The text is refused with the invalid-input answer when it is longer than 200 characters or contains a NUL character, on both the page and the API.
- The products page has a search form (GET to `/products`, a `q` text input and a Search button) above the table. The box keeps the text searched for. The form works without JavaScript.
- The store query adds a `WHERE` on `strpos(lower(...))` for name and code, with the text as a bound parameter. The query is built once, with the filter optional. No schema change, no index.
- The query string is passed to route handlers as a new `query` field on the request context.
- `docs/api.md` describes the `q` parameter.
- Departure from the spec's Design section and the approved plan: `src/app.ts` reads the query string by splitting on `?` and using `URLSearchParams`, not `new URL(...)` as both specify. The code comment gives the reason: `new URL` throws on a path such as `//`, outside the request's error handling. The test "answers a request whose path starts with two slashes" passes.

## How verified

Commands run on the PR branch at this stage: `bash scripts/test.sh` (typecheck; vitest: 12 test files, 123 tests passed; invoice-service pytest: 20 passed; no failures in the output) and `npm run build` (no errors in the output). The 21 search tests are in `test/products-search.test.ts`.

Acceptance criteria:

- AC1: test/products-search.test.ts "matches the name", "matches the code, ignoring case" and page test "filters the table and keeps the text in the search box" - passed
- AC2: test/products-search.test.ts "returns the matches with the same shape as the full list" - passed
- AC3: test/products-search.test.ts "ignores case" (store and API) - passed
- AC4: test/products-search.test.ts "filters the table and keeps the text in the search box" (asserts the search box holds `value="bolt"` in the markup; the browser screenshot `zforge-evidence/issue-4/review-e2e-1.png` from the ai-review stage, taken on the code as of d8484b8, shows the box holding `bolt` and the BOLT-M6 row) - passed
- AC5: test/products-search.test.ts "shows the search text as text, not as markup" and "shows a product name as text, not as markup" - passed
- AC6: test/products-search.test.ts "returns all products with no q or an empty q" and "returns every product for no text or empty text" - passed
- AC7: test/products-search.test.ts "matches % and _ literally" (store and API) - passed
- AC8: test/products-search.test.ts "does not match the price" (asserts `640` returns no products) and "does not match the stock" (asserts `120` returns no products) - passed
- AC9: test/products-search.test.ts "refuses a search text that is too long or has a zero byte" (API and page, 400 answers) - passed
- AC10: test/products-search.test.ts "trims the text, and spaces only show all products" - passed
- AC11: test/products-search.test.ts "filters the table and keeps the text in the search box" (asserts the GET form to `/products`, the `q` input and the Search button) - passed

Not verified:

- A browser click on the Search button: only the form's markup and the GET it produces are tested.
- Performance at catalogue size: the tests seed six products; no timing at a few hundred products was run.
- Automated security scan: the `/security-review` skill was denied by the permission mode in this run. A manual review of the diff is in `security.md`.
- Automated code review in this stage: the `/code-review` run did not complete (its git command was denied), so it produced no findings. The review was done by reading the diff; see `review.md`.
- Simplify pass: run inline without its four sub-agents. It applied one change (the single query in `listProducts`, commit b5a38d4); the other candidates are in `review.md`.

## Risk and rollback

- Low risk: a read-only query path, a text-only search with a bound parameter, and an added optional field on the request context. Other callers keep the old behaviour when no search text is given.
- Rollback: revert the commits. No data, schema or configuration changes.
- Reach is as before: the application has no sign-in, so anyone who can reach the page can search (as with the rest of the application).
- Three nits are open and listed in `review.md`: a literal `+` in `q` decodes to a space; the POST redirect drops the search; there is no index (by design at this size).

## Out of scope

- Live search that updates the list on each key press. The ticket's "searched as it is typed" is read as literal matching; the search runs on submit.
- Searching by price or stock, reorder level or weight; searching customers, orders or invoices.
- Pagination, sorting, table column changes, fuzzy or accent-folding matching.
- Changing how products are added, edited or seeded.
