# Plan: search the order list by customer (issue-94, PR #125)

Tier: medium. Spec: `zforge-evidence/issue-94/spec.md` (approved). Tests: `bash scripts/test.sh`. Build: `npm run build`.
Install (only if needed): `bash scripts/install.sh`. No other project command is used by this plan.

Each task starts with a failing test, then the change, then a green run of `bash scripts/test.sh`. The test command runs
the type check and every test, so each task is checked as a whole. The last task runs the build.

## Acceptance criteria map

| Criterion | Tasks |
|---|---|
| 1. `/orders?customer=mill` shows only matching customers' orders | 2, 3 |
| 2. Case does not matter | 2 |
| 3. Field above the list does the same search and keeps the text | 3 |
| 4. Empty or spaces-only search shows the full list | 1, 3 |
| 5. `%` and `_` match literally | 1, 2 |
| 6. Sort links keep the search | 4 |
| 7. Customer account sees only its own matching orders; field shows the text | 3, 4 |
| 8. Repeated `customer` uses the first value | 1, 3 |
| 9. `/api/orders` and `/api/orders.csv` unchanged | 5 |

## Task 1: parse the search text and escape LIKE wildcards

Files:
- Create `src/orders/search.ts`.
- Create `test/orders-search.test.ts`.

Steps:
1. Write `test/orders-search.test.ts` first. It covers:
   - `parseCustomerSearch(new URLSearchParams('customer=mill'))` returns `'mill'`.
   - `customer=%20%20Mill%20` returns `'Mill'` (trimmed).
   - a missing or spaces-only value returns `''`.
   - repeated `customer=mill&customer=ann` returns `'mill'` (first value).
   - `escapeLike('50%_off\\x')` returns `'50\\%\\_off\\\\x'`.
   Expected before the change: fails, because the module does not exist.
2. Implement `src/orders/search.ts`:
   - `export function parseCustomerSearch(query: URLSearchParams): string`: `query.getAll('customer')[0] ?? ''`, then trim.
   - `export function escapeLike(text: string): string`: prefix each of `\`, `%`, `_` with a backslash.
   This is the only place that parses the value. It is not the same as `parseSort`, which falls back on repeats; the spec asks for the first value.
3. Run `bash scripts/test.sh`. Expected result: passes.

Commit: `Parse the customer search text and escape LIKE wildcards`

## Task 2: store filter by customer name

Files:
- Edit `src/orders/store.ts`.
- Edit `test/orders.test.ts`, in a new `describe('order list customer search', ...)` block placed after `order list sorting`.

Steps:
1. Write the failing tests first, using the existing `startApp`, `newProduct`, `CUSTOMER` helpers, and the customer creation pattern of the sorting block. The data holds customers `Miller & Sons`, `Ann Mill`, `Smith` (plus a name with `%`, `_` and a backslash, and one with a quote). Tests call `listOrders` directly and cover:
   - Every assertion keeps only the rows whose order id the block created (the sorting block does the same). The database is shared by the file, so other customers may match too.
   - `mill` finds `Miller & Sons` and `Ann Mill`; `MILL`, `Mill` and `mill` give the same orders (criteria 1, 2).
   - `100%` matches only a customer named with a literal `%`; `a_b` only a literal `_`; `\` only a literal backslash (criterion 5).
   - a customer id combined with a name filter returns only that customer's matching orders.
   - no name filter returns every order, as before.
   Expected before the change: fails, because the filter is not accepted.
2. Change `listOrders(pool, customerId?, nameContains?)` in `src/orders/store.ts`:
   - When `nameContains` is a non-empty string, add the condition `c.name ILIKE $n ESCAPE '\\'` (in the TS template literal, so the SQL reads `ESCAPE '\'`), with the bound value `` `%${escapeLike(nameContains)}%` `` imported from `./search.js`.
   - Build the SQL with a parameter list, so the search text is never concatenated into SQL.
   - With no filter, the SQL and results are unchanged. `/api/orders` keeps calling `listOrders(pool, customerOf(account))`, and `listOrderExport` keeps calling `listOrders(pool, customerId)`.
3. Run `bash scripts/test.sh`. Expected result: passes.

Commit: `Filter the order list by customer name in the store`

## Task 3: route reads the search and applies it after the customer restriction

Files:
- Edit `src/orders/routes.ts` (the `GET /orders` route only).
- Edit `test/orders.test.ts` (same new describe block as task 2).

Steps:
1. Write the failing tests first:
   - `GET /orders?customer=mill` (staff session) lists only the matching orders.
   - `GET /orders?customer=` and `GET /orders?customer=%20%20` list the full list.
   - `GET /orders?customer=mill&customer=smith` uses `mill` (criterion 8).
   - A customer account (a test customer session, as in `test/access-customer.test.ts` and `test/helpers/access.ts`) opening `/orders?customer=<another customer's name>` gets no rows of that customer. It sees its own matching orders only (criterion 7).
   - The page's search input holds the trimmed search text, HTML-escaped, after the page loads (criteria 3, 7).
   Expected before the change: fails.
2. In `GET /orders`: `const search = parseCustomerSearch(query);` then `listOrders(pool, customerOf(account), search)`, so the search only narrows the set the customer restriction already allows.
3. Change the signature to `ordersPage(orders: ListedOrder[], customerView = false, search = ''): Html` in `src/orders/pages.ts`, and update the route call to `ordersPage(sortOrders(rows, sort), isCustomer(account), search)`. Add the search form above the table in this task: `<form method="get" action="/orders">` with `<input name="customer" maxlength="100" value="${search}">` and a submit button. The form is the only use of `search` here; the sort links come in task 4.
4. Run `bash scripts/test.sh`. Expected result: passes.

Commit: `Apply the customer search on the order list route`

## Task 4: sort links that keep the search

Files:
- Edit `src/orders/pages.ts` (`ordersPage` sort links only).
- Edit `test/orders.test.ts` (same new describe block).

Steps:
1. Write the failing tests first:
   - the page's `value` attribute holds the trimmed search, and a search with `"`, `<`, `&` appears HTML-escaped there (criteria 3, 7).
   - with search `Miller & Sons`, the sort links contain `/orders?sort=customer&amp;customer=Miller%20%26%20Sons` (criterion 6). The `&` is escaped by the template, and `encodeURIComponent` keeps the name as one value.
   - with no search, the existing exact sort-link markup is still present, e.g. `<th class="number"><a href="/orders?sort=total">Total</a></th>` (already asserted in `test/orders.test.ts` around line 385). Do not change it.
   Expected before the change: fails.
2. Build the sort-link hrefs with a helper in `src/orders/pages.ts` that returns a plain `string`, not `Html`. A plain string is escaped by `render` in `src/web/html.ts`, so the `&` becomes `&amp;`. When `search` is empty, the hrefs are exactly the current ones. When it is not empty, the href is `/orders?sort=<key>&customer=${encodeURIComponent(search)}`.
3. Run `bash scripts/test.sh`. Expected result: passes.

Commit: `Add the customer search field and keep it in the sort links`

## Task 5: API and CSV unchanged

Files: none changed; `test/orders.test.ts` and `test/orders-csv.test.ts` already cover these.

Steps:
1. Add one test in the new describe block: `GET /api/orders?customer=mill` (or `/api/orders.csv?customer=mill`) returns all orders, not the filtered set (criterion 9). Expected before the change: passes (the route ignores the query), so this test guards against a regression. It is not a failing-first test; say so in the commit.
2. Run `bash scripts/test.sh`. Expected result: passes.

Commit: `Test that the API and CSV ignore the customer search`

## Task 6: build and final check

Steps:
1. Run `npm run build`. Expected result: passes.
2. Run `bash scripts/test.sh`. Expected result: passes.

Commit: none (no file changes unless a fix is needed).

## Notes for the build

- Keep the change inside `src/orders/**` and `test/**`. Do not touch `zforge.yaml`, `.zforge/**`, `.claude/**` or `.github/workflows/**`.
- No migration, no dependency, no change to `/api/orders` or the CSV export.
- Formatting: zforge formats the change's files. The plan has no formatting step.
- The tests use the local database through the variables the run prompt names. Read them from the environment; do not start services or hard-code values.
