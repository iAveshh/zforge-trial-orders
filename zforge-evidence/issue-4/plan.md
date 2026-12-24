# Plan: search products by name or code (issue-4)

Spec: `zforge-evidence/issue-4/spec.md` (approved as redrafted, 11 criteria, no live search).
Tier: medium. Test command: `bash scripts/test.sh` (typecheck, then `npm test`, then the invoice-service pytest). Build command: `npm run build`. Install command: `bash scripts/install.sh`.

Every test step runs `bash scripts/test.sh`. The database for the tests comes from the `ZFORGE_DB_*` variables in the environment; nothing here starts a service or sets a value.

Criterion to task map:

| Criterion | Tasks |
|---|---|
| 1 `/products?q=bolt` lists matches only | 2, 4 |
| 2 `/api/products?q=bolt` returns the same, same shape | 3 |
| 3 `q=BOLT` equals `q=bolt` | 2, 3 |
| 4 search box filled with `bolt` | 4 |
| 5 HTML in `q` and in names shown as text | 4 |
| 6 no `q` or empty `q` returns all | 2, 3 |
| 7 `%` and `_` literal | 2, 3 |
| 8 only name and code matched | 2 |
| 9 over 200 characters or NUL refused, page and API | 3, 4 |
| 10 trimmed `q`; spaces only shows all | 3 |
| 11 GET form, `q` input, Search button | 4 |

Implementation note on the spec's Design section: the spec names `new URL(request.url, ...)` as the way to read the query. This plan reads the query with `URLSearchParams` on the part of `request.url` after the first `?` instead. `new URL('//', 'http://localhost')` throws "Invalid URL", and that call sits outside the `try` in `src/app.ts`, so one such request would stop the server. The `query` the handlers receive is the same, so the acceptance criteria do not change.

---

## Task 1: Store tests for the match rules (written first, committed with Task 2)

Files:
- Create: `test/products-search.test.ts`

Rule for every task: a commit is made only after `bash scripts/test.sh` passes. A failing run is never committed. Task 1 has no commit of its own; its file is committed with Task 2.

Steps:
1. Write `test/products-search.test.ts` with a `describe('product search store')` block. In `beforeAll`, call `createTestDatabase()` from `test/helpers/database.ts` and keep the handle (the database starts empty: the migrations seed no products); in `afterAll`, call its `drop()`, as the other test files do. Then `addProduct(db.pool, product)` for these products (type `NewProduct` from `src/products/store.ts`; fields `code, name, priceCents, taxRate, stock, reorderLevel, weightGrams`):
   - `BOLT-M6` "Hex bolt M6, box of 100" priceCents 640, stock 120
   - `NUT-M6` "Hex nut M6" priceCents 120, stock 5
   - `wsh-10` "Washer 10mm" priceCents 15, stock 900
   - `PCT-1` "Coating 100% solids" priceCents 2500, stock 7
   - `UND_1` "Under_score part" priceCents 300, stock 2
   - `ZZ-9` "Plain item" priceCents 999, stock 42
2. Tests:
   - `listProducts(pool, 'bolt')` returns exactly `BOLT-M6` (criterion 1).
   - `listProducts(pool, 'BOLT')` equals `listProducts(pool, 'bolt')` (criterion 3).
   - `listProducts(pool, 'WSH')` returns `wsh-10` (code match ignores case).
   - `listProducts(pool, '%')` returns only `PCT-1` (criterion 7); `listProducts(pool, '_')` returns only `UND_1`.
   - `listProducts(pool, '6')` returns `BOLT-M6` and `NUT-M6`.
   - `listProducts(pool, '640')` returns `[]`, because the price of `BOLT-M6` is not searched (criterion 8).
   - `listProducts(pool)` and `listProducts(pool, '')` return all six (criterion 6). Their order is compared with `SELECT code FROM products ORDER BY code` run on the same pool, so the expected order uses the database's own collation and does not depend on the test machine.
3. Run `bash scripts/test.sh`. Expected result: fails, because `listProducts` does not yet accept a search argument (type error from the typecheck step, or failing assertions). This failing run is only a check that the tests bite; nothing is committed here.

## Task 2: Store search with strpos

Files:
- Modify: `src/products/store.ts`
- Commit includes: `test/products-search.test.ts` from Task 1

Steps:
1. Change `listProducts` to `listProducts(pool: pg.Pool, search = ''): Promise<Product[]>`.
2. When `search` is empty, run `SELECT ${COLUMNS} FROM products ORDER BY code` unchanged.
3. When there is text, run `SELECT ${COLUMNS} FROM products WHERE strpos(lower(name), lower($1)) > 0 OR strpos(lower(code), lower($1)) > 0 ORDER BY code` with `[search]` as the bound parameter. Do not build SQL from the text.
4. Run `bash scripts/test.sh`. Expected result: passes, including Task 1's tests. Commit now (only this green state): `Filter products by name or code in the store`

## Task 3: Query string to handlers, and the API search

Files:
- Modify: `src/http/router.ts` (add `query: URLSearchParams` to `Context`, with a doc comment: "The query string of the request; empty when there is none.")
- Modify: `src/app.ts` (keep the `split('?', 1)` on line 53 for routing; build the query from the text after the first `?` with `URLSearchParams`, and pass `query` in the `handle(...)` call near line 63)
- Modify: `src/products/routes.ts` (the `GET /api/products` handler reads `q`)
- Create or modify: `test/products-search.test.ts` (route-level block)

Steps:
1. Add route-level tests using `startApp()` from `test/helpers/app.ts`. Each `startApp()` call gets its own new database, so the route block has its own fixture: in its `beforeAll`, start the app and seed the same six products through `addProduct(app.db.pool, product)`. It does not reuse the store block's database, so there is no duplicate-code clash. `app.get(path)` builds the URL by plain string concatenation, so a path such as `//` reaches the server unchanged. Tests:
   - `app.get('/api/products?q=bolt')` returns `json.products` with only `BOLT-M6` and the same object shape as an item of `app.get('/api/products').json.products` (criterion 2).
   - `q=BOLT` gives the same list as `q=bolt` (criterion 3).
   - `q=%25` returns only the product with `%` in its name; `q=_` (or `q=%5F`) returns only the product with `_` (criterion 7).
   - `q=%20bolt%20` returns the same as `q=bolt`; `q=%20%20` returns all products (criterion 10).
   - `/api/products` with no `q` and with `q=` returns all products (criterion 6).
   - Named test `refuses a search text that is too long or has a zero byte, on the API`: a `q` of 201 `x` characters (`'x'.repeat(201)`) and `q=a%00b` both return status 400 with `json.error` equal to `{ code: 'invalid_input', message: expect.any(String) }` (criterion 9).
   - A `q` of exactly 200 characters returns 200 (boundary). Also 200 `x` characters wrapped in spaces (`' ' + 'x'.repeat(200) + ' '`) returns 200, because the length is measured after trimming (criterion 9).
   - Named test `answers a request whose path starts with two slashes, then keeps serving`: `app.get('//')` returns status 404, and the next request `app.get('/health')` returns status 200. This checks that a request with an odd URL does not stop the server.
2. Run `bash scripts/test.sh`. Expected result: the new route tests fail (the handler ignores `q`). Not committed.
3. Implement:
   - `router.ts`: add the `query` field to `Context`.
   - `app.ts`: compute the query without the URL constructor. Take `const at = (request.url ?? '').indexOf('?')` and `const query = new URLSearchParams(at < 0 ? '' : (request.url ?? '').slice(at + 1))`, with a comment that the URL constructor is not used because it throws on a path such as `//`, outside the `try`. Pass `query` to `found.route.handle(...)`. Do not change the `split('?', 1)` on the path.
   - `products/routes.ts`: `GET /api/products` handler becomes `async ({ pool, query }) => ({ json: { products: await listProducts(pool, searchText(query)) } })`, where `searchText(query)` returns `readText({ q: query.get('q') ?? '' }, 'q', 'Search', { max: 200, optional: true })`. Import `readText` from `../http/input.js`. Put `searchText` next to `fromForm` in the same file.
4. Run `bash scripts/test.sh`. Expected result: passes. The typecheck passes because `app.ts` is the only place a `Context` is built. Commit now (only this green state): `Pass the query string to handlers and search the products API`

## Task 4: The products page search form and page tests

Files:
- Modify: `src/products/routes.ts` (`productsPage(products, search)`, the `GET /products` handler)
- Modify: `test/products-search.test.ts` (page block)

Steps:
1. Add page tests using `startApp()`:
   - `app.get('/products?q=bolt')` has status 200, its markup contains `<form method="get" action="/products">`, an `<input type="search" name="q"` element whose `value="bolt"`, and a `<button>Search</button>` (criteria 4 and 11). The table contains `BOLT-M6` and not `NUT-M6`, `ZZ-9` (criterion 1).
   - `app.get('/products?q=%3Cb%3Ebold%3C%2Fb%3E')` (that is `<b>bold</b>`) shows the text escaped: the markup contains `&lt;b&gt;bold&lt;/b&gt;` and does not contain `<b>bold</b>` (criterion 5). Add a product whose name contains `<i>tag</i>`, and check its name appears escaped in the table on `/products` (criterion 5).
   - `app.get('/products')` (no `q`) has an empty search box, `value=""`, and lists every product (criterion 6).
   - Named test `refuses a search text that is too long or has a zero byte, on the page`: `app.get('/products?q=' + 'x'.repeat(201))` and `app.get('/products?q=a%00b')` return a 4xx status (400), the markup contains the message from `readText` (`Search is too long (at most 200 characters)` for the long text, `Search has a character that is not allowed` for the NUL text; `readText` uses the label `Search`), and the markup does not contain `<table` (criterion 9). `readText` refuses with `invalid()`, which is status 400 with code `invalid_input`.
2. Run `bash scripts/test.sh`. Expected result: fails (no form, no filter on the page). Not committed.
3. Implement `productsPage(products: Product[], search: string): Html`:
   - Above the existing `<div class="table">`, add exactly `<form method="get" action="/products"><label>Search <input type="search" name="q" value="${search}" /></label> <button>Search</button></form>`. The `value` goes through the `html` template, which escapes it. The page test asserts the same string `<form method="get" action="/products">`.
   - Keep the table and the add-product form unchanged.
   - No script is added.
4. `GET /products` handler: `async ({ pool, query }) => { const search = searchText(query); return { page: productsPage(await listProducts(pool, search), search) }; }`. The refusal of an invalid `q` comes from `readText` and is shown by `failure()` in `app.ts` as the error page with status 400. Check the existing error-page path returns 400 for `invalid`.
5. Run `bash scripts/test.sh`. Expected result: passes. Commit now (only this green state): `Add a search form to the products page`

## Task 5: API documentation

Files:
- Modify: `docs/api.md`

Steps:
1. Under `## Products`, change the first line to say that `GET /api/products` returns `{ "products": [ ... ] }` and that the optional `q` query parameter returns only products whose name or code contains the text, ignoring case; `%` and `_` are matched literally; an empty `q` returns all products; text longer than 200 characters or containing a zero byte is refused with `invalid_input`.
2. Run `bash scripts/test.sh`. Expected result: passes (the docs change adds no test; the run confirms nothing else broke).

Commit message: `Document the product search parameter`

## Task 6: Build and full check

Steps:
1. Run `npm run build`. Expected result: passes.
2. Run `bash scripts/test.sh`. Expected result: passes.

No commit: this task only checks.

---

## Notes for the build

- Use only the commands `bash scripts/test.sh`, `npm run build` and `bash scripts/install.sh`.
- Do not change `zforge.yaml`, `.github/workflows/**`, `.claude/**`, `.zforge/**`, or the schema (no migration).
- Do not add formatting steps: zforge formats the change's files.
- No live search and no script in the page.
- Do not read the query with the `URL` constructor in `src/app.ts` (see Task 3).
- Every commit message in this plan ends with the trailer line `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>` (a blank line before it).
- Environment limit: `scripts/test.sh` also runs the invoice-service pytest, and `scripts/install.sh` may need `pypi.org` or `files.pythonhosted.org`. If a step fails because a call was refused by the network limit, record it as an environment limit and do not work around it.
