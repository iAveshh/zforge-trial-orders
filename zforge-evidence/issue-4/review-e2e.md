# End to end check: issue-4 (PR 16), ai-review

The app did not start this round (Review facts), so no request was sent with `review http` or `review screenshot`, and the app was not exercised. Each criterion was checked from the code and the trusted test run (`zforge-evidence/issue-4/test-output.txt`, exit 0, 123 tests passed including the 21 in `test/products-search.test.ts`). No new screenshot was taken this round.

Criterion by criterion (no end to end request this round; verdicts rest on the code and the tests):

1. Search lists only name or code matches: not exercised end to end; code and test "matches the name" pass. Not run this round.
2. API search returns the same products in the `products` array: not exercised end to end; test "returns the matches with the same shape as the full list" passes. Not run this round.
3. `BOLT` and `bolt` match the same: not exercised end to end; test "ignores case" passes. Not run this round.
4. Search box shows `bolt`: not exercised end to end (no screenshot this round); test asserts `value="bolt"` in the page markup and passes. The screenshot from the previous round was on an earlier commit and is not used here.
5. HTML is shown as text: not exercised end to end; tests "shows the search text as text" and "shows a product name as text" pass.
6. No `q` or empty `q` returns all products: not exercised end to end; two tests pass.
7. `%` and `_` match literally: not exercised end to end; test "matches % and _ literally" passes.
8. Only name and code are matched: not exercised end to end; tests "does not match the price" and "does not match the stock" pass.
9. Length over 200 or NUL refused on page and API: not exercised end to end; test "refuses a search text that is too long or has a zero byte" passes.
10. Surrounding spaces trimmed; spaces-only shows all: not exercised end to end; test "trims the text" passes.
11. GET search form without JavaScript: not exercised end to end; test checks the markup and the GET route. The browser click was not run.

Result: 0 passed and 0 failed end to end, because nothing was exercised this round.
