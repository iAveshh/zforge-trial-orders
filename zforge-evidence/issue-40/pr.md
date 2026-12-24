# Warehouses: table (issue-40)

## Why

The application stores one stock only, and the second warehouse in use since January has no record in the database. This change adds a `warehouses` table, seeds it with the existing warehouse `Main`, and adds an API to list and add warehouses. Stock per warehouse is a later change.

## What changed

Planned, not built yet:

- Migration `db/migrations/004_warehouses.sql` creates the `warehouses` table (unique name, city) and inserts `Main`.
- New `src/warehouses/` store and routes for `GET /api/warehouses` and `POST /api/warehouses`, registered in `src/app.ts`.
- Duplicate names answer 409 `name_taken`; invalid input answers 400 `invalid_input`.
- `docs/api.md` gets a Warehouses section.
- Tests in `test/warehouses.test.ts`.

## How verified

Not built yet. The plan is to run the type check, the API tests for the new routes and the migration, and the build, and to check each acceptance criterion in the spec.

## Risk and rollback

Additive change: one new table and two routes. No existing route, table or column changes. Rollback: drop the `warehouses` table and remove migration `004` from `schema_migrations`. Medium tier.

## Out of scope

- Stock per warehouse.
- Linking orders, shipments or invoices to a warehouse.
- An HTML page, editing or deleting warehouses.
