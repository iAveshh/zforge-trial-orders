# Review of issue-94 (customer search on the order list), verify stage

Diff reviewed: `git diff main...HEAD` on `zforge/issue-94`, limited to the change files in `zforge-work/changed-files.txt`: `src/orders/pages.ts`, `src/orders/routes.ts`, `src/orders/search.ts`, `src/orders/store.ts`, `test/access-pages.test.ts`, `test/orders-search.test.ts`, `test/orders.test.ts`. Read by hand from `git diff`. `/code-review` and `/simplify` were not run. An independent reviewer subagent answered the pre-done checkpoint (see `checkpoint record`).

## Spec compliance

- AC1 `/orders?customer=mill` narrows to matching customers: `test/orders.test.ts` "finds the customers whose name contains the text, ignoring letter case" and "shows only the matching orders on the staff list". Met.
- AC2 Case is ignored: same test as AC1 (`ILIKE`). Met.
- AC3 Field above the list does the same search and keeps its text: `ordersPage` renders the GET form with `value` set to the search text; "shows the trimmed search text in the search field, escaped". Met. The submit itself is a plain HTML GET form, checked by markup, not in a browser.
- AC4 Empty or spaces-only search shows the full list: "shows the full list for an empty or spaces-only search". Met.
- AC5 `%`, `_` and `\` match literally: `escapeLike` in `src/orders/search.ts`, `ESCAPE '\'` in `listOrders`, "matches a literal percent sign, underscore and backslash". Met.
- AC6 Sort links keep the search: `listHref` adds `customer=` to every sort link; "keeps the search in each sort link, escaped" and "keeps the search when the list is sorted". Met.
- AC7 A customer sees only its own matching orders: `listOrders` ANDs the name filter onto `o.customer_id = $1`; "keeps a customer account to its own orders under a search". Met.
- AC8 First repeated `customer` value is used: `parseCustomerSearch`; "uses the first customer value when the parameter is repeated". Met.
- AC9 `/api/orders` and `/api/orders.csv` unchanged: `listOrders` and `listOrderExport` call without a search; "leaves the API list and the CSV export whole under a customer search". Met.

Non-goals respected: no migration, no schema change, no new dependency, no change to `/api/orders` or the CSV.

## Correctness and code quality

- The search text is only ever a bound parameter (`$n`). `escapeLike` covers `\`, `%` and `_`; the explicit `ESCAPE '\'` clause matches it. The TypeScript template string `'\\'` yields `'\'` in SQL.
- The customer restriction and the name filter are combined with AND, so the search cannot widen a customer's results.
- Empty and spaces-only search is no filter: `parseCustomerSearch` trims, and `if (nameContains)` is false for `''`.
- The page escapes the search text through the `html` template. Sort and status links use `encodeURIComponent` for the search, so `&` stays inside one value.
- Status filter, sort and search combine: `listHref` carries all three. The status filter is applied after the customer scope in `routes.ts`.
- `test/access-pages.test.ts`: the customer list check replaced the shared `expectNoActions` helper with inline assertions. The helper banned any `<form` or `<button`; the inline check now allows exactly one `<form method="get" action="/orders">` and one `<button`, because the list has a search form. Every other negative check of the helper is kept (`method="post"`, "Pay back", "Record a return", `name="productId"`, the E-mails heading, "Resend"). The three checks dropped in an earlier run were restored in commit `1b6fce5`. The relaxation is narrow and deliberate; a future GET form on this page would no longer be caught by this test alone.
- No dead code found in the new code. No unrelated file changes in the change list.

### Open findings (not fixed in this run)

- Minor, spec silent: submitting the search form does not carry an active `sort` value, because the form has no hidden `sort` field. The status filter is carried (hidden input). Consequence: searching while sorted by customer or total returns to date order. This does not break any acceptance criterion, which only asks that sort links keep the search (AC6). Left open for a follow-up; a person can decide whether the form should keep the sort.
- Nit: the search text has no server-side length limit; the `maxlength="100"` attribute is a browser hint only. A longer value only matches fewer rows, as the spec says.
- Nit: `zforge-evidence/issue-94/test-output.txt` contains a pytest line ("43 passed") from the test command; it does not affect the vitest result.

## Cross-ticket check (merged since the last verification)

Checked the specs of issue-88, 89, 90, 96, 101, 102, 103, 104, 106 against the current code on the branch:

- #88 (City column), #90 (Lines column): both add columns to `ordersPage`. Header and cell counts match (8 and 8), and the new columns are in the right order (City after Customer, Lines before Total). No clash.
- #89 (status filter): `filter.ts` and the status links in `pages.ts` combine with this change's search. No clash.
- #96 (discount code): the `SUMMARY` query gained `discountCode`; this change does not touch it. No clash.
- #101 (totals moved to `src/pricing/totals.ts`), #102 (no shipping for an empty order): `orderTotals` is in `totals.ts` with the zero-line rule; this change only calls it. No clash.
- #103 (pino request log), #104 (`csv-stringify`), #106 (`shortCode` removed): present on the branch; no name or rule clash with the search change.

No same-name, same-number or contradicting-rule clashes found.

## Result

Spec met for all nine acceptance criteria. No defects found in the change. One open minor finding (search form drops the active sort) and two nits, listed above.
