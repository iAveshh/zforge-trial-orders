# Search products by name or code

## Why

The catalogue has a few hundred products. On the products page a user has to scroll the whole list to find one, and the API has no way to ask for a subset.

## What changed

- `/products?q=<text>` and `GET /api/products?q=<text>` return only the products whose name or code contains the text, ignoring case. `%` and `_` are matched as ordinary characters. The text is trimmed; empty or spaces-only text returns all products.
- Text longer than 200 characters, or containing a NUL character, is refused with the invalid-input answer on both the page and the API.
- The products page has a search form (GET to `/products`, a `q` text input and a Search button) above the table. The box keeps the text searched for. The form works without JavaScript.
- The store query adds a `WHERE` on `strpos(lower(...))` for name and code, with the text as a bound parameter. The query is built once, with the filter optional. No schema change, no index.
- The query string is passed to route handlers as a new `query` field on the request context.
- `docs/api.md` describes the `q` parameter, including that a literal `+` must be sent as `%2B`, because a raw `+` in a URL is read as a space.
- The code reads the query string by splitting on `?` and using `URLSearchParams`, not `new URL(...)` as the spec's Design section says. The code comment gives the reason: `new URL` throws on a path such as `//`, outside the request's error handling. The test "answers a request whose path starts with two slashes" covers it.

## How verified

Commands run in this stage on the tree committed as b36c0ae: `bash scripts/test.sh` (typecheck with no errors; vitest: 14 test files, 147 tests passed, no failures; this includes the customer-page and low-stock tests that came in with the merge from `main`) and `npm run build` (no errors printed). The 22 search tests are in `test/products-search.test.ts`.

Acceptance criteria:

- AC1: test/products-search.test.ts "matches the name", "matches the code, ignoring case" and page test "filters the table and keeps the text in the search box" - passed
- AC2: test/products-search.test.ts "returns the matches with the same shape as the full list" - passed
- AC3: test/products-search.test.ts "ignores case" (store and API) - passed
- AC4: test/products-search.test.ts "filters the table and keeps the text in the search box" (asserts the search box holds `value="bolt"` in the markup). The browser screenshot `zforge-evidence/issue-4/review-e2e-1.png` was taken in an earlier stage on an earlier commit (d8484b8) and shows the box holding `bolt` - passed
- AC5: test/products-search.test.ts "shows the search text as text, not as markup" and "shows a product name as text, not as markup" - passed
- AC6: test/products-search.test.ts "returns all products with no q or an empty q" and "returns every product for no text or empty text" - passed
- AC7: test/products-search.test.ts "matches % and _ literally" (store and API) - failed

AC7 is failed in part. The `%` and `_` cases pass (store and API). A raw `+` in the `q` of an API URL is read as a space, so `q=CLIP+10` does not find the product `CLIP+10`. No test covers that raw case, and the test "matches a plus sign only when it is sent as %2B" passes but is not evidence for AC7 as written. The decoding is unchanged on purpose: the browser form sends a typed space as `+`, so changing it would break multi-word searches. Whether the API should read a raw `+` literally is for the approver.
- AC8: test/products-search.test.ts "does not match the price" (asserts `640` returns no products) and "does not match the stock" (asserts `120` returns no products) - passed
- AC9: test/products-search.test.ts "refuses a search text that is too long or has a zero byte, on the API" and "... on the page" (400 answers) - passed
- AC10: test/products-search.test.ts "trims the text, and spaces only show all products" - passed
- AC11: test/products-search.test.ts "filters the table and keeps the text in the search box" (asserts the GET form to `/products`, the `q` input and the Search button) - passed

Not verified:

- A browser click on the Search button: only the form's markup and the GET it produces are tested.
- Performance at catalogue size: the tests seed a few products; no timing at a few hundred products was run.
- Automated security scan: the `/security-review` skill was denied by the permission mode in this run. A manual review of the diff is in `security.md`.
- Automated code review: `/code-review` ran at medium effort in this stage and returned two findings, both covered in `review.md`.
- Simplify pass: run inline in this stage, report only, without its four sub-agents; no change needed (see `review.md`).

## Risk and rollback

- Low risk: a read-only query path, a text-only search with a bound parameter, and an added optional field on the request context. Other callers keep the old behaviour when no search text is given.
- Rollback: revert the commits. No data, schema or configuration changes.
- Reach is as before: the application has no sign-in, so anyone who can reach the page can search.
- Open for the approver: whether a raw `+` in `q` should match a literal plus on the API (docs now say send `%2B`); the POST redirect drops the search (nit); there is no index (by design at this size).

## Out of scope

- Live search that updates the list on each key press. The ticket's "searched as it is typed" is read as literal matching; the search runs on submit.
- Searching by price or stock, reorder level or weight; searching customers, orders or invoices.
- Pagination, sorting, table column changes, fuzzy or accent-folding matching.
- Changing how products are added, edited or seeded.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
