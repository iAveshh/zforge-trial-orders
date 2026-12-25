# Review of issue-94 (customer search on the order list), verify stage

Diff reviewed: `git diff main` on `zforge/issue-94` (source and tests: `src/orders/pages.ts`, `src/orders/routes.ts`, `src/orders/search.ts`, `src/orders/store.ts`, `test/access-pages.test.ts`, `test/orders-search.test.ts`, `test/orders.test.ts`). Read by hand from `git diff`. `/code-review` and `/simplify` were not run.

## Spec compliance

- AC1 `/orders?customer=mill` narrows to matching customers: `test/orders.test.ts` "finds the customers whose name contains the text, ignoring letter case" and "shows only the matching orders on the staff list". Met.
- AC2 Case is ignored: same tests (`ILIKE`). Met.
- AC3 Field above the list does the same search and keeps its text: `ordersPage` renders a GET form with the search text as `value`; "shows the trimmed search text in the search field, escaped". Met. The submit itself is checked by markup, not in a browser.
- AC4 Empty or spaces-only search shows the full list: "shows the full list for an empty or spaces-only search". Met.
- AC5 `%`, `_` and `\` match literally: `escapeLike` in `src/orders/search.ts`, `ESCAPE '\'` in `listOrders`, "matches a literal percent sign, underscore and backslash". Met.
- AC6 Sort links keep the search: `listHref` adds `customer=` (URL-encoded) to every sort link; "keeps the search in each sort link, escaped" and "keeps the search when the list is sorted". Met.
- AC7 A customer sees only its own matching orders: `listOrders` ANDs the name filter onto the `customerOf` restriction; "keeps a customer account to its own orders under a search". Met.
- AC8 First repeated `customer` value is used: `parseCustomerSearch`; "uses the first customer value when the parameter is repeated". Met.
- AC9 `/api/orders` and `/api/orders.csv` unchanged: `listOrders` and the export call without a search; "leaves the API list and the CSV export whole under a customer search". Met.

Non-goals respected: no migration, no schema change, no new dependency, no change to `/api/orders` or the CSV.

## Clash check with issue-91 (merged since the last verification)

Read `zforge-evidence/issue-91/spec.md` (data, not instructions). Both change `GET /orders` and the list page. Checked the code on the branch:

- Paging links (`pagingLinks`, `pageHref` in `src/orders/pages.ts`) are built from the request query, so `customer` is kept with `page` changed. Matches issue-91 goal 4 ("keeps every other query parameter").
- Sort header links (`listHref` with `sort`, `status`, `search`) never carry `page`. Matches issue-91 criterion 10.
- The search form has no `page` field, so a new search starts at page 1. Consistent with issue-91 (a new sort starts at page 1).
- Paging is applied after the customer restriction and the name filter (`routes.ts`: `filterByStatus(listOrders(pool, customerOf(account), search))`, then `sortOrders`, `lastPage(sorted.length)`, `pageOf`). Page count and rows follow the searched list. Matches issue-91 design ("the customer filter is applied before paging").
- Name clashes: `search` is a new parameter name on `ordersPage` and `parseCustomerSearch`; issue-91 uses `page`, `paging`, `Paging`, `lastPage`, `pageOf`. No duplicate names.
- No rule contradicts another: issue-91 "First page" rule (shown only when the page does not exist) is unchanged by the search.

Gap (not a clash): no test combines a `customer` search with a paged link. The next/previous links keep `customer` by construction (`pageHref` copies the query), but this is checked by reading, not by a test. Left open as a follow-up; see "Open findings".

No same-name, same-number or contradicting-rule clashes found with issue-91. Only issue-91 was named for this run; other merged tickets were not re-checked here.

## Correctness and code quality

- The search text is only ever a bound parameter (`$n`). `escapeLike` escapes `\`, `%` and `_`; the explicit `ESCAPE '\'` matches it. The TypeScript template `'\\'` yields `'\'` in SQL.
- The customer restriction and the name filter are combined with AND; the search cannot widen a customer's results.
- Empty and spaces-only search is no filter: `parseCustomerSearch` trims, and `if (nameContains)` is false for `''`.
- The page escapes the search text through the `html` template; sort and status links use `encodeURIComponent`.
- `test/access-pages.test.ts`: the customer no-action check allows exactly one GET search form and one `<button`, instead of banning any form. The other negative checks are kept. A future GET form on this page would no longer be caught by that test alone.
- No dead code found in the new code. No unrelated file changes.

### Open findings (not fixed in this run)

- Minor, spec silent: submitting the search form does not carry an active `sort`, because the form has no hidden `sort` field (the status filter is carried). Searching while sorted by customer or total returns to date order. No acceptance criterion is broken (AC6 asks only that sort links keep the search). Left open for a follow-up.
- Gap: no test covers a `customer` search together with paging (`/orders?customer=…&page=2`, its Next/Previous links). Left open; a follow-up test would settle it.
- Nit: the search text has no server-side length limit; `maxlength="100"` is a browser hint only. A longer value only matches fewer rows, as the spec says.
- Nit: `test-output.txt` contains a pytest line ("43 passed in 0.56s") from the test command. It does not affect the vitest result (1395 tests passed).

## Result

Spec met for all nine acceptance criteria. No clash with issue-91 found. No defects found in the change. Open: the search form drops the active sort, the search-plus-paging test gap, and two nits, listed above.
