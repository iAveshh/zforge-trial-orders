# Plan: order the products by name (issue-227)

The products page and the product API list products by name, ignoring upper and lower case, then by code. A search keeps that order. All other product lists keep code order.

Four tasks. Each leaves the tests green. The last task runs the build.

## Tasks

### Task 1: The product list can sort by name, and code order stays the default

Files: `src/products/store.ts`, `test/products-search.test.ts`

1. Write the failing test first. In the store section of `test/products-search.test.ts`, add:
   - `listProducts(db.pool, '', 'name')` returns the codes in the order of `lower(name)`, then `code`. Expected for the fixture: `PCT-1` (Coating), `BOLT-M6` (Hex bolt), `NUT-M6` (Hex nut), `ZZ-9` (Plain item), `UND_1` (Under_score), `wsh-10` (Washer). Check it against the fixture's real names before writing the expected list.
   - Two products with names that differ only in case, and one pair with equal names, come out in code order.
   - `listProducts(db.pool)` and `listProducts(db.pool, '', 'code')` still return code order (the existing test covers the default).
2. Command: `bash scripts/test.sh`. Expected: the new name-order test fails; the other tests pass.
3. Implement in `src/products/store.ts`: add an exported type `ProductSort = 'code' | 'name'` and a fixed map from it to SQL text (`code` to `code`, `name` to `lower(name), code`). Add a third parameter `sort: ProductSort = 'code'` to `listProducts`. Use the map in the `ORDER BY`. The search stays a bound parameter; the sort text never comes from input.
4. Command: `bash scripts/test.sh`. Expected: all tests pass.
5. Commit message: `Sort product list by name when asked`, then a blank line and `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

Acceptance criteria covered: 4 (ties by code), 5 (default stays code).

### Task 2: The products page and the product API list by name, also when searching

Files: `src/products/routes.ts`, `test/products-search.test.ts`

1. Write the failing tests first, in the API and page sections of `test/products-search.test.ts`:
   - `GET /api/products` lists the fixture in name order, with ties by code.
   - `GET /api/products?q=6` keeps name order: `BOLT-M6` (Hex bolt M6, box of 100) comes before `NUT-M6` (Hex nut M6). Check the fixture names before writing the expected list.
   - The products page with no search lists rows in the same order as the API.
   - The API answer for one product has the same fields as before.
2. Command: `bash scripts/test.sh`. Expected: the new tests fail; the existing tests pass.
3. Implement in `src/products/routes.ts`: the `GET /api/products` route and the `GET /products` page pass `'name'` as the sort. Their search, counts and answers do not change.
4. Command: `bash scripts/test.sh`. Expected: all tests pass.
5. Commit message: `List products by name on the page and in the API`, then a blank line and `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

Acceptance criteria covered: 1 (page), 2 (API), 3 (search keeps the order), 6 (same fields).

### Task 3: The API document states the name order

Files: `docs/api.md`

1. Edit the `GET /api/products` entry (line 46). Add one sentence: the products are listed by name, ignoring case, then by code, and a search keeps that order. Keep the existing sentences.
2. No test. Check by reading the entry.
3. Commit message: `Document the name order of the product API`, then a blank line and `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

### Task 4: The whole change builds and the other lists keep code order

Files: none changed unless the build fails.

1. Command: `bash scripts/test.sh`. Expected: all tests pass, including the existing code-order tests for the new-order picker, the price lists, the reports and seeding.
2. Command: `npm run build`. Expected: passes.
3. If either fails, fix the cause in the task that made the change, then rerun both.

Acceptance criteria covered: 5 (other lists keep code order), and the build check for all.

## Notes

- No migration: the number 024 is not used.
- No protected file changes: `.zforge/`, `.claude/`, `.github/`, `zforge.yaml`, `AGENTS.md` and `CLAUDE.md` stay untouched.
- The tests read the database settings from the environment; nothing is hard-coded.
