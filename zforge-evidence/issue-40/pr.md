# Warehouses: table (issue-40)

## Why

The application stores one stock only, and the second warehouse in use since January has no record in the database. This change adds a `warehouses` table, seeds it with the existing warehouse `Main` in `Millbrook`, and adds an API to list and add warehouses. Stock per warehouse is a later change.

## What changed

Planned, not built yet:

- Migration `db/migrations/NNN_warehouses.sql` (the next free number when built; `004` today) creates the `warehouses` table, a unique index on `lower(name)` and inserts `Main` in `Millbrook`.
- New `src/warehouses/` store and routes for `GET /api/warehouses` and `POST /api/warehouses`, registered in `src/app.ts`.
- Duplicate names, compared regardless of case, answer 409 `name_taken`; invalid input answers 400 `invalid_input`.
- `docs/api.md` gets a Warehouses section.
- Tests in `test/warehouses.test.ts`.

## How verified

Not built yet. The plan is to run the type check, the API tests for the new routes and the migration, and the build, and to check each acceptance criterion in the spec.

## Risk and rollback

Additive change: one new table, one index and two routes. No existing route, table or column changes. Rollback: drop the `warehouses` table and remove its migration row from `schema_migrations`. Medium tier.

## Out of scope

- Stock per warehouse.
- Linking orders, shipments or invoices to a warehouse.
- An HTML page, editing or deleting warehouses.
