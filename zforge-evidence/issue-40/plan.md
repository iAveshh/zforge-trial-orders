# Plan: Warehouses table (issue-40, PR #55)

Tier: medium. Spec: `zforge-evidence/issue-40/spec.md` (approved). Migration number: `007`, as the requester asked in the revision (`db/migrations/007_warehouses.sql`). `main` already has `004_outbox.sql`, so `004` is taken; `005` and `006` belong to other changes that land first, so the gap is expected. The migrate runner (`pending()` in `src/db/migrate.ts`) accepts the gap, but it refuses any unapplied migration numbered at or below the newest one already applied. So `007` must not run in any database before `005` and `006` are applied; if `005` or `006` lands after `007` has run anywhere, the runner refuses it and the numbering has to be settled first. Check the folder again before the first task: if `007` is taken, stop and comment on the PR rather than picking another number.

Commands the build runs: `bash scripts/test.sh` (tests, type check and API/page tests), `npm run build` (build). Install with `bash scripts/install.sh` only if the dependencies are missing. The tests read the database address from the environment variables the run prompt lists; do not set or print them.

Each task leaves the tree green: its test and its implementation are committed together, after the test has been seen to fail first.

## Task 1: Migration `007_warehouses.sql` and the seeded warehouse

Covers acceptance criteria 1 (table and columns) and 2 (one row, `Main` in `Millbrook`).

Files:
- Create `test/warehouses.test.ts`.
- Create `db/migrations/007_warehouses.sql`.

Steps:
1. Write `test/warehouses.test.ts` with these tests, using `startApp()` (test/helpers/app.ts) and `app.db.pool`:
   - After the migrations, `SELECT name, city FROM warehouses` returns exactly one row, `Main` and `Millbrook`.
   - Inserting `main` after `Main` directly into the table fails with Postgres code `23505` (the `lower(name)` unique index).
   - Inserting a blank name (`'  '`) fails with Postgres code `23514` (the `CHECK`).
   Stop the app in `afterEach`, as the existing API tests do.
2. Run `bash scripts/test.sh`. Expected: the new tests fail (relation `warehouses` does not exist). The other tests pass.
3. Create `db/migrations/007_warehouses.sql`:
   - `CREATE TABLE warehouses (id serial PRIMARY KEY, name text NOT NULL, city text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), CHECK (name ~ '\S' AND city ~ '\S'));`
   - `CREATE UNIQUE INDEX warehouses_name_lower_key ON warehouses (lower(name));`
   - `INSERT INTO warehouses (name, city) VALUES ('Main', 'Millbrook');`
4. Run `bash scripts/test.sh`. Expected: all tests pass.

Commit message:
```
Add the warehouses table with the Main warehouse (issue-40)

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>
```

## Task 2: Store, routes, list and create

Covers acceptance criteria 3 (list, ordered by id) and 4 (create returns 201, and the list shows it).

Files:
- Create `src/warehouses/store.ts`, following `src/customers/store.ts`:
  - `Warehouse` type: `id`, `name`, `city`.
  - `readWarehouse(fields)`: `readText(fields, 'name', 'Name', { max: 100 })` and `readText(fields, 'city', 'City', { max: 100 })`.
  - `listWarehouses(pool)`: `SELECT id, name, city FROM warehouses ORDER BY id`.
  - `addWarehouse(pool, warehouse)`: `INSERT ... RETURNING id, name, city`.
- Create `src/warehouses/routes.ts` exporting `warehouseRoutes` with `GET /api/warehouses` (answers `{ warehouses }`) and `POST /api/warehouses` (status 201, the new row).
- Edit `src/app.ts`: import `warehouseRoutes` and add it to the `routes` array after `...customerRoutes`.
- Extend `test/warehouses.test.ts`:
  - `GET /api/warehouses` answers 200 with `{ warehouses: [{ id, name: 'Main', city: 'Millbrook' }] }`, where `id` is checked as a number (`expect.any(Number)`).
  - `POST /api/warehouses` with `{ "name": "North", "city": "Eastford" }` answers 201 with the new warehouse (`id` a number, `name` `North`, `city` `Eastford`), and a following GET lists it after `Main`.

Steps:
1. Add the tests above. Run `bash scripts/test.sh`. Expected: the new tests fail (404 for `/api/warehouses`).
2. Create the store, the routes, and the `app.ts` registration.
3. Run `bash scripts/test.sh`. Expected: all tests pass.

Commit message:
```
Add the warehouses list and create API (issue-40)

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>
```

## Task 3: Validation, duplicate names and the unique guard

Covers acceptance criteria 1 (unique regardless of case), 5 (409 `name_taken`), 6 (400 `invalid_input` for missing, empty or whitespace-only fields) and 7 (over 100 characters).

Files:
- Edit `src/warehouses/store.ts`:
  - In `addWarehouse`, catch only Postgres error code `23505` whose constraint is `warehouses_name_lower_key`. Rethrow it as `conflict('name_taken', 'A warehouse with this name already exists')`, importing `conflict` from `src/http/errors.ts` (next to `invalid`). Rethrow every other error unchanged.
  - Do not add a separate pre-check query; the index is the guard. The message comes from the catch.
- Tests in `test/warehouses.test.ts`:
  - Missing, empty and whitespace-only `name` or `city` answer 400 `invalid_input`, and add no row (check the row count).
  - A duplicate name answers 409 `name_taken`, for `Main`, `main` and `MAIN` (acceptance 5), and adds no row.
  - A `name` or `city` of 101 characters answers 400 `invalid_input`, and a 100-character one is accepted.

Steps:
1. Add the tests. Run `bash scripts/test.sh`. Expected: only the duplicate-name (409) test fails. The validation tests and the 100-character test are regression guards that already pass after Task 2, because `readWarehouse` uses `readText` with `max: 100`.
2. Add the catch in `addWarehouse` and check the `name_taken` path.
3. Run `bash scripts/test.sh`. Expected: all tests pass.

Commit message:
```
Refuse invalid and duplicate warehouses (issue-40)

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>
```

## Task 4: API documentation

Covers acceptance criterion 8.

Files:
- Edit `docs/api.md`:
  - Add a `## Warehouses` section after `## Customers`, with `GET /api/warehouses` (returns `{ "warehouses": [ ... ] }`, oldest first) and `POST /api/warehouses` (body `{ "name", "city" }`, returns the warehouse with status 201, names unique regardless of case). Include an example body like the customer example.
  - In the Errors table, add `POST /api/warehouses` to the calls of `invalid_input`, `too_large` and `foreign_origin`. Add a `name_taken` row (409, "A warehouse with this name already exists", calls `POST /api/warehouses`). Add `GET /api/warehouses` and `POST /api/warehouses` to the calls of `internal_error`.

Steps:
1. Edit the document. No test is needed for prose; the test step below checks that nothing else broke.
2. Run `bash scripts/test.sh`. Expected: all tests pass.

Commit message:
```
Document the warehouses API (issue-40)

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>
```

## Task 5: Full check

Covers acceptance criterion 9 (existing tests, type check and build pass).

Steps:
1. Run `bash scripts/test.sh`. Expected: every test passes, including the type check.
2. Run `npm run build`. Expected: passes.
3. Make no further change unless one of the checks fails; if one does, fix it in the task that owns it and rerun both commands.

No commit is needed unless step 3 changed a file.

## Coverage of the spec's acceptance criteria

| Criterion | Task |
|---|---|
| 1. Table, not-empty name and city, unique index on `lower(name)` | 1 (table, index), 3 (duplicates) |
| 2. Exactly one row, `Main` in `Millbrook`, after migrations | 1 |
| 3. `GET /api/warehouses` returns `{ warehouses }` ordered by id | 2 |
| 4. `POST` returns 201 and the list shows it | 2 |
| 5. Duplicate name in any case returns 409 `name_taken`, no row | 3 |
| 6. Missing, empty or whitespace `name` or `city` returns 400 `invalid_input`, no row | 3 |
| 7. Over 100 characters returns 400 `invalid_input` | 3 |
| 8. `docs/api.md` has a `Warehouses` heading | 4 |
| 9. Existing tests, type check and build pass | 5 |

## Out of scope

Stock per warehouse, orders, shipments and invoices linked to warehouses, an HTML page, edit and delete, and any change to `/health` or existing routes. The `products.stock` column and stock movements are not touched.
