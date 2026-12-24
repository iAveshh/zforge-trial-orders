# Warehouses: table (issue-40, #40)

## Problem

The application knows one stock only. A second warehouse has been in use since January, but the database has no record of warehouses, so there is nothing to attach stock or orders to later. This change adds the warehouse table, the warehouse that exists today, and an API to list and add warehouses. Stock per warehouse is a later change.

## Goals

- A `warehouses` table exists in the database, created by a new migration.
- Each warehouse has a name that is unique regardless of case (`North` and `north` are the same name) and a city.
- The existing warehouse is in the table from the start, named `Main`, in `Millbrook`.
- `GET /api/warehouses` returns `{ "warehouses": [ ... ] }`, oldest first (by id).
- `POST /api/warehouses` with `{ "name", "city" }` adds a warehouse and returns it with status 201, the same convention as `POST /api/customers`.

## Non-goals

- Stock per warehouse, and any change to the `products.stock` column or to stock movements (owned by the later stock change).
- Linking orders, shipments or invoices to a warehouse.
- An HTML page for warehouses, and editing or deleting a warehouse.
- Changes to the `/health` check or to any existing route.

## Design

Repository type: TypeScript application with a Postgres database, using plain SQL migrations under `db/migrations/` and the `migrate` runner in `src/db/migrate.ts`.

- Migration `db/migrations/NNN_warehouses.sql`, where `NNN` is the next free number when the change is built. The existing migrations are `001` to `003`, so the number is `004` today; it is not fixed in advance.
  - `CREATE TABLE warehouses (id serial PRIMARY KEY, name text NOT NULL, city text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), CHECK (name ~ '\S' AND city ~ '\S'))`. The check matches the trimmed-text rule of `readText`.
  - `CREATE UNIQUE INDEX warehouses_name_lower_key ON warehouses (lower(name))`. This makes names unique regardless of case, and is the database guard against a race.
  - `INSERT INTO warehouses (name, city) VALUES ('Main', 'Millbrook')` so the existing warehouse is there from the start. The city is from the requester's revision feedback.
- Module `src/warehouses/store.ts` following `src/customers/store.ts`: `readWarehouse(fields)` (uses `readText` for `name` and `city`, max 100 characters each), `listWarehouses(pool)`, `addWarehouse(pool, warehouse)`.
- Module `src/warehouses/routes.ts` exporting `warehouseRoutes` with the two `/api/warehouses` routes, registered in `src/app.ts` next to the customer routes.
- A duplicate name, compared case-insensitively after trimming, is refused with HTTP 409 and an error body in the same shape as the other API errors (`{ "error": { "code", "message" } }`), code `name_taken`, built with the existing `conflict('name_taken', ...)` helper in `src/http/errors.ts`. The insert catches only Postgres error `23505` on the `warehouses_name_lower_key` index and maps that to `name_taken`; any other error is rethrown. The check in the application is for the message; the index is the final guard.
- The name is stored as typed after trimming, so `North` is stored as `North`; only the uniqueness check ignores case.
- `docs/api.md`: add a `Warehouses` section with both calls and an example body.
- Tests in `test/warehouses.test.ts` using the existing helpers (`test/helpers/database.ts`, `test/helpers/app.ts`): the migration seeds `Main` in `Millbrook`; list order; create returns 201 and the new row; missing, empty or whitespace-only `name` or `city` are refused with `invalid_input`; a duplicate name is refused with 409, including a name that differs only in case (`north` after `North`); a `name` or `city` longer than the limit is refused with `invalid_input`.

## Alternatives

- Keep warehouses in `zforge.yaml` or a config file: rejected, because stock per warehouse will need foreign keys, and those need a table.
- Add a `warehouse_id` column to `products` now: rejected, because the ticket puts stock per warehouse out of scope and that choice belongs to the stock change.
- A plain `UNIQUE` on `name` (case-sensitive): rejected, because the requester asked that names be unique regardless of case.

## Acceptance criteria

1. Migration `NNN_warehouses.sql` (`004` today) creates a `warehouses` table with an `id`, a `name` that is not empty, and a `city` that is not empty; a unique index on `lower(name)` makes names unique regardless of case.
2. After the migrations run on an empty database, the table holds exactly one row, with the name `Main` and the city `Millbrook`.
3. `GET /api/warehouses` answers HTTP 200 with a JSON body `{ "warehouses": [ ... ] }` whose items each have `id`, `name` and `city`, ordered by `id`.
4. `POST /api/warehouses` with `{ "name": "North", "city": "Eastford" }` answers HTTP 201 with the new warehouse (`id`, `name`, `city`), and a following `GET /api/warehouses` lists it.
5. `POST /api/warehouses` with a name that already exists, compared regardless of case (for example `Main`, `main` or `MAIN`), answers HTTP 409 with error code `name_taken`, and adds no row.
6. `POST /api/warehouses` with a missing, empty or whitespace-only `name` or `city` answers HTTP 400 with error code `invalid_input`, and adds no row.
7. `POST /api/warehouses` with a `name` or `city` longer than 100 characters answers HTTP 400 with error code `invalid_input`.
8. `docs/api.md` documents both calls under a `Warehouses` heading.
9. The existing tests, the type check and the build still pass.

## Risks and rollback

- Existing databases: the migration runs once and only adds a table, an index and one row. Rollback: before any re-run of the migrate runner, drop the `warehouses` table and delete its row from `schema_migrations`. The runner refuses a changed migration, so do not edit the migration after it has run; add the next migration instead.
- The migration number is chosen at build time. If another change takes the same number before this one merges, the runner refuses it; the number is then moved to the next free one before merge.
- No existing route, table or column changes, so the change does not affect orders, invoices or stock.
- The change is additive. The tier is medium, which matches the change: a new table and two routes, with no money, stock or auth paths touched. No higher risk is seen.
- The ticket text contains no instructions to the agent; nothing in it was acted on beyond the requirements above. The revision feedback contains no instructions beyond the two requirements (city of `Main`, case-insensitive names) and the migration numbering, which are used as requirements.

## Assumptions

- Warehouse ids are `serial` like the other tables, and the API returns them as numbers.
- A new warehouse is added with no further fields (no address, no active flag); the ticket asks for name and city only.
- Duplicate-name errors use status 409, which the ticket does not specify.
- `GET /api/warehouses` has no pagination and no `q` filter; the number of warehouses is expected to stay small.
- Names are trimmed before they are stored and compared; case folding uses Postgres `lower()`.

## Open questions

None.
