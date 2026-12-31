# Plan: find the warehouses of a city over the API (issue-237)

The API can now answer with the warehouses of one city, so the driver app no longer downloads all of them. Two tasks, both small. Tier: low. Tasks: 2.

## Checks by people

- Drivers read the list on their tablets before the app uses it. No test can show this, so a person checks it and no task builds it (ticket criterion 5).

### Task 1: The API lists only the warehouses of the city asked for

A driver's app asks for one city and gets only those warehouses, in the same form and order. Without a city, or with a blank one, the answer stays the full list.

Files: `test/warehouses-city.test.ts` (new), `src/warehouses/store.ts`, `src/warehouses/routes.ts`.

1. Write the failing test first. Create `test/warehouses-city.test.ts` with `startApp()` (the seed has `Main` in `Millbrook`). Add a warehouse `North` in `Eastford` through `POST /api/warehouses`. Insert `South` with city `' MILLBROOK '` directly through `app.db.pool.query`, because the API trims input and the stored side must match too. Cases:
   - `GET /api/warehouses?city=Millbrook` returns `Main` and `South`, each with `id`, `name`, `city`, `phone`, in id order, equal to the matching entries of the list without `city`.
   - `?city=%20millbrook%20` and `?city=MILLBROOK` return the same two.
   - `?city=Mill` and `?city=Nowhere` return status 200 and `{ warehouses: [] }`.
   - `?city=%25` and `?city=_` return `{ warehouses: [] }`: `%` and `_` are plain characters.
   - `?city=` and `?city=%20%20` return exactly what `GET /api/warehouses` returns without `city`.
   - Command: `bash scripts/test.sh`. Expected before the change: the new cases fail (the city is ignored, so they get every warehouse); the rest passes.
2. Store function. In `src/warehouses/store.ts`, add `listWarehousesInCity(pool: pg.Pool, city: string): Promise<Warehouse[]>`, running `SELECT id, name, city, phone FROM warehouses WHERE lower(btrim(city)) = lower(btrim($1)) ORDER BY id` with `[city]` as the bound parameter. Leave `listWarehouses` unchanged: the stock report and the warehouse pages use it.
3. Route. In `src/warehouses/routes.ts`, the `GET /api/warehouses` handler takes `query` from the context and does `const city = (query.get('city') ?? '').trim();`, then `const warehouses = city ? await listWarehousesInCity(pool, city) : await listWarehouses(pool);` and returns `{ json: { warehouses } }`. Import `listWarehousesInCity`. Do not add a length limit: a long city gets an empty list, not a 400.
4. Run `bash scripts/test.sh`. Expected: exits 0; the new file passes; `test/warehouses.test.ts` passes unchanged.
5. Commit: `Find the warehouses of a city over the API (issue-237)`.

Existing tests that could break: none. No answer gets a new field, so the whole-answer comparisons keep their form. The one `toEqual` on the list, in `test/warehouses.test.ts`, calls the list without `city` and stays as it is. `test/warehouse-phone.test.ts`, `test/warehouse-by-id.test.ts`, `test/stock-report.test.ts` and `test/warehouses-page.test.ts` do not call the list with `city`.

### Task 2: The API docs describe the city filter

The list in the API reference says how to ask for one city, and what a blank city does.

Files: `docs/api.md` (the `## Warehouses` section, around line 143).

1. In `docs/api.md`, after the sentence on `GET /api/warehouses` (line 143), add: the optional query `city` lists only the warehouses of that city, in the same form and order, for example `GET /api/warehouses?city=Millbrook`. Letter case and spaces around the city are ignored, and the whole city name must match. A blank `city` lists all warehouses.
2. Commands: `npm run build` passes, then `bash scripts/test.sh` exits 0.
3. Commit: `Document the city filter of the warehouse list (issue-237)`.

## Acceptance criteria, by task

1. `GET /api/warehouses?city=Millbrook` returns only the Millbrook warehouses, same fields and order: Task 1.
2. Letter case and spaces around the city make no difference: Task 1.
3. A city with no warehouse gives 200 and an empty list: Task 1.
4. Without `city`, the answer is as before: Task 1.
5. Drivers read the list on their tablets: a person's check (see above).
6. A blank `city` gives the same answer as without it: Task 1.

## Not in this change

- No migration, no package file, no CI or agent setting, no stored data change. The web warehouse pages and the single-warehouse route stay as they are.
