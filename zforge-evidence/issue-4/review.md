# Review: issue-4 (product search)

Scope: the diff of the PR branch against the default branch, excluding evidence: docs/api.md, src/app.ts, src/http/router.ts, src/products/routes.ts, src/products/store.ts, test/products-search.test.ts. Reviewed against `zforge-evidence/issue-4/spec.md`, criteria 1 to 11. HEAD is b5a38d4.

## Current code-review

The `/code-review` run at low effort in this stage did not complete: its compound git command was denied by the shell rules, so it produced no findings. This review was done by reading the diff directly, with single allowed git calls. The findings below from earlier runs are labelled with their source.

## Spec compliance

- AC1 (name or code, any case, page): store tests "matches the name", "matches the code, ignoring case"; page test "filters the table and keeps the text in the search box".
- AC2 (API, same shape): API test "returns the matches with the same shape as the full list".
- AC3 (case): "ignores case" (store and API).
- AC4 (search box holds the text): page test asserts `value="bolt"` in the markup, and runs on HEAD. The browser screenshot `zforge-evidence/issue-4/review-e2e-1.png` (see `review-e2e.md`) was taken in the ai-review stage on the code as of d8484b8, before commits c617bd4 (import merge), 65fb69e (stock test) and b5a38d4 (query build). It shows the search box holding `bolt` and the BOLT-M6 row. The app was not re-run on HEAD and the screenshot was not re-taken here; the HEAD store and route tests cover the query behind the result.
- AC5 (HTML shown as text): "shows the search text as text, not as markup" and "shows a product name as text, not as markup".
- AC6 (no q or empty q lists all): "returns all products with no q or an empty q" and the store "returns every product" test.
- AC7 (% and _ literal): store "matches % and _ literally"; API test of the same name.
- AC8 (name and code only): store "does not match the price" (asserts `640`) and "does not match the stock" (asserts `120`).
- AC9 (200 limit, NUL refused, page and API): API and page tests "refuses a search text that is too long or has a zero byte".
- AC10 (trim; spaces-only shows all): API "trims the text, and spaces only show all products".
- AC11 (GET form, works without JavaScript): page test asserts the GET form to `/products`, the `q` input and the Search button. A browser click was not run; the GET the form produces is covered by the route tests.

## Correctness

- SQL: the search text is the bound parameter `$1`; `strpos` on `lower()` gives plain substring matching, so `%` and `_` have no wildcard meaning.
- Empty text takes the original query unchanged.
- The page escapes the search value through the `html` template; a test covers it.
- Error paths: over-length or NUL text gives a 4xx with the message on the page and `invalid_input` on the API.
- Deviation from the plan and the spec's Design section: `src/app.ts` splits the query string by index instead of `new URL(...)`, because `new URL` throws on a path such as `//` outside the `try` block. The test "answers a request whose path starts with two slashes" covers it.

## Findings from the AI reviewer (ai-review stage, round 1)

1. low, Two imports from `../http/input.js` in `src/products/routes.ts`. Resolved: merged into one import in commit c617bd4; the current file has one line.
2. low, Criterion 8 stock case had no test. Resolved: "does not match the stock" added in commit 65fb69e.

The AI reviewer's round 1 covered the code up to d8484b8. Commits c617bd4, 65fb69e and b5a38d4 came after it and have not been through the AI reviewer; the two findings above are the fixes for the first two. b5a38d4 (the store change below) is not covered by any AI review.

## Findings from the earlier verify run (committed in 04234a6, code-review at medium effort)

3. nit, open, API only: AC7 says each character of `q` is matched literally, and a raw `+` in the URL is decoded as a space by `URLSearchParams` (form encoding). A product whose name or code contains a literal `+` is therefore found on the API only by sending `%2B`. The page path is correct: a browser form submission encodes a typed `+` as `%2B`. The raw-URL API case is open for the reviewer; it is not documented in docs/api.md. Left open: changing the decoding or documenting it is a decision for a person.
4. nit, open: after adding a product on the page, the POST redirects to plain `/products`, dropping the active search. Left open: a behaviour choice outside AC1 to AC11.
5. nit, open (by design): `strpos` cannot use an index and scans every row. Correct at the current catalogue size; the plan adds no index.

## Simplify pass (this stage)

- Reuse: a case-insensitive search of `src/` for `like`, `lower(` and `strpos` found only the new `listProducts` query (the other match is an error message in `src/db/migrate.ts`). The text readers are `readText`, `readWhole` and `readFields` in `src/http/`; the new `q` input uses `readText`, as the spec requires. `src/shared/text.ts` exports `formatCents`, `parseHundredths` and `shortCode`, none of which reads search text. No new code re-implements an existing helper, as far as this search shows.
- Altitude: the `query` field on `Context` is the general mechanism. Candidate: `src/app.ts` could take `query` from the same split that builds `path`. Outcome: skipped; the index-based parse is deliberate, to avoid the throw on `//` described above.
- Simplification: `listProducts` repeated the `SELECT` text in two branches. Fixed: one query with an optional `WHERE`, committed in b5a38d4 ("Build the product search query once"). The change was tested after the edit: the test script reported 123 tests passed with no failures, and the build reported no errors.
- Efficiency: `lower($1)` is evaluated per row; negligible at this size. Skipped.
- The simplify pass was done inline on this small diff rather than with four parallel agents.

## Open findings

- Finding 3 (`+` decodes to a space), finding 4 (the redirect drops the search), finding 5 (no index). Each is a nit outside the spec, carried from the earlier verify run (committed in 04234a6, the only commit that changed this review file) and not re-checked against a new code-review; reported for the approver.
