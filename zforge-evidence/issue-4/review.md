# Review: issue-4 (search products by name or code)

Reviewed the diff from the parent of the first change commit (352e294^) to HEAD, against `zforge-evidence/issue-4/spec.md`. Files in scope (`zforge-work/changed-files.txt`): `docs/api.md`, `src/app.ts`, `src/http/router.ts`, `src/products/routes.ts`, `src/products/store.ts`, `test/products-search.test.ts`.

## Spec compliance

- AC1 (name or code, any case, page): store tests "matches the name", "matches the code, ignoring case"; page test "filters the table and keeps the text in the search box".
- AC2 (API, same shape): API test "returns the matches with the same shape as the full list".
- AC3 (case): "ignores case" (store and API).
- AC4 (search box holds the text): page test asserts `value="bolt"`. The browser screenshot named in the spec was NOT taken: no browser tool was run in this stage. Only the markup check is evidence for AC4.
- AC5 (HTML shown as text): "shows the search text as text, not as markup" and "shows a product name as text, not as markup".
- AC6 (no q or empty q lists all): "returns all products with no q or an empty q" and the store "returns every product" test.
- AC7 (% and _ literal): store "matches % and _ literally"; API test of the same name.
- AC8 (name and code only, not price): store "does not match the price".
- AC9 (200 limit, NUL refused, page and API): API and page tests "refuses a search text that is too long or has a zero byte".
- AC10 (trim; spaces-only shows all): API "trims the text, and spaces only show all products".
- AC11 (GET form, works without JavaScript): page test asserts the GET form to `/products`, the `q` input and the Search button.

## Deviation from the approved plan

- `src/app.ts` takes the query string by splitting on `?` and using `URLSearchParams`, not `new URL(request.url, base)` as the plan says. The reason is in the code comment: `new URL` throws on a path such as `//`, which would fall outside the `try` block. The test "answers a request whose path starts with two slashes" covers it. The code comment states the throw; it was not re-run here.

## Correctness

- SQL: the search text is the bound parameter `$1`; `strpos` on `lower()` gives plain substring matching, so `%` and `_` have no wildcard meaning.
- Empty text takes the original query unchanged.
- The page escapes the search value through the `html` template; a test covers it.
- Error paths: over-length or NUL text gives a 4xx with the message on the page and `invalid_input` on the API.
- No dead code found; no unrelated source changes.

## Code-review findings (medium effort, run in this stage)

1. nit, open: `src/app.ts` line 26 area. A raw `+` in `q` decodes to a space (form encoding), so a product whose name or code contains a literal `+` is found only by sending `%2B`. Not in the spec; docs/api.md does not say so. Left open: changing decoding or documenting it is a decision for the human.
2. nit, open: `src/products/routes.ts` line 101 area. After adding a product on the page, the POST redirects to plain `/products`, dropping the active search. Left open: a behaviour choice outside AC1-AC11.
3. nit, open: `src/products/routes.ts` line 2 and line 4. Two imports from `../http/input.js`. Same as simplify item 1 below.
4. nit, open: `src/products/store.ts` line 122 area. The `strpos` search cannot use an index and scans every row. Correct at the current catalogue size; the plan adds no index.

## Simplify findings (inline, report only; no edits were made)

1. Merge the two imports from `../http/input.js` into one (reuse). Same as code-review 3.
2. `listProducts` repeats the `SELECT ${COLUMNS} FROM products` text in both branches; one query with an optional `WHERE` and a parameter list would do the same job (simplification).
3. `src/app.ts` could take `query` from the same split that builds `path`; left as is because the index-based parse is deliberate (judgement call).
4. `lower($1)` is evaluated per row; negligible at this size; skipped.
5. Altitude: no special-case layering; the `query` field on `Context` is the general mechanism. No change.

None of the simplify items is applied in this run; the code is unchanged since the build run. The four cleanup sub-agents were not launched; the pass was done inline on this small diff.

## Summary

No correctness defects found. All findings above are nits and are open. The change is complete against AC1-AC11 except the AC4 browser screenshot, which was not taken.
