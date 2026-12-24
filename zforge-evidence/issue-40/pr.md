# Add the warehouses table and API

## Why

The application stores one stock only, and the second warehouse in use since January has no record in the database, so there is nothing to attach stock or orders to later. This change adds a `warehouses` table, seeds it with the existing warehouse `Main` in `Millbrook`, and adds an API to list and add warehouses. Stock per warehouse is a later change.

## What changed

- A new migration creates the `warehouses` table. Names are unique regardless of letter case (a unique index on `lower(name)`), and `name` and `city` must contain text. The migration inserts `Main` in `Millbrook`.
- `GET /api/warehouses` returns the warehouses, oldest first. `POST /api/warehouses` adds one and answers 201 with the new warehouse.
- A name that already exists, in any letter case, answers 409 `name_taken`. A missing, empty or blank `name` or `city`, or one longer than 100 characters, answers 400 `invalid_input`.
- The routes are registered in `src/app.ts` next to the customer routes. No existing route, table or column changed.
- `docs/api.md` has a Warehouses section, and the error table lists the new calls.

## How verified

- AC1: test/warehouses.test.ts "refuses a second warehouse whose name differs only in case" and "refuses a blank name" - passed
- AC2: test/warehouses.test.ts "has the Main warehouse in Millbrook from the start, and only that one" - passed
- AC3: test/warehouses.test.ts "lists the Main warehouse with its id, name and city" - passed
- AC4: test/warehouses.test.ts "adds a warehouse with 201, and the list shows it after Main" - passed
- AC5: test/warehouses.test.ts "refuses a name that exists in any letter case with 409 name_taken, and adds no row" - passed
- AC6: test/warehouses.test.ts "refuses a missing, empty or blank name or city with 400, and adds no row" - passed
- AC7: test/warehouses.test.ts "refuses a name or city of 101 characters with 400, and accepts one of 100" - passed
- AC8: manual check of docs/api.md (Warehouses section and the error table) - passed
- AC9: the type check and the test suite (`bash scripts/test.sh`, 215 tests passed) and the build (`npm run build`) - passed

Not verified: no manual check against a running server or a browser; the checks above are the test suite and a read of the docs.

## Risk and rollback

Additive change: one new table, one index, one seeded row and two routes. No existing route, table or column changes, so orders, invoices and stock are not affected. Rollback before any re-run of the migrate runner: drop the `warehouses` table and delete its row from `schema_migrations`. Medium tier.

## Out of scope

- Stock per warehouse, and any change to `products.stock` or stock movements.
- Linking orders, shipments or invoices to a warehouse.
- An HTML page for warehouses, and editing or deleting a warehouse.
- Pagination or a search filter on the warehouse list.
