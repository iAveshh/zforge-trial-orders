# Keep a phone number for each warehouse (issue-222, #222)

## Problem

Drivers call the warehouse, and the staff look its number up on a paper list. The number should be stored with the warehouse and shown by the API.

## Goals

- A warehouse can be saved with a phone number.
- The API shows the phone number of every warehouse.
- Warehouses that exist already show an empty phone number, with no other change to them.

## Non-goals

- The warehouse pages do not show or edit the phone number (the ticket puts them out of scope).
- Changing the phone number of a warehouse that already exists is not added (the ticket puts it out of scope).
- The phone number of a customer is not changed. It is the model for this change only.

## Design

The change follows the phone number of a customer (migration 023), with the same rules.

- A new migration `db/migrations/024_warehouse_phone.sql` adds `phone text NOT NULL DEFAULT ''` to `warehouses`. Existing rows get the empty text.
- `src/warehouses/store.ts`: `NewWarehouse` and `Warehouse` get a `phone` field. `readWarehouse` reads it with `readText(fields, 'phone', 'Phone', { max: 40, optional: true })`, so it is trimmed, at most 40 characters, with no content check. `addWarehouse` inserts `phone` (`INSERT ... (name, city, phone)`) and returns it with `RETURNING id, name, city, phone`. `listWarehouses` and `getWarehouse` select `phone`. This is the same way `addCustomer` stores its phone.
- Every object literal typed as `Warehouse` or `NewWarehouse` in `src` and `test` gets the new field (the typed fixtures are found by searching for those type names before the change).
- `src/warehouses/routes.ts` needs no change: `POST /api/warehouses` and `GET /api/warehouses` pass the store's answer on.
- `docs/api.md` (section Warehouses): describe the optional `phone` and show it in the `GET` and `POST` answers.
- Tests: a new test file for the phone of a warehouse (store, answers, the 40-character limit, a non-text value refused, the empty default) and a migration test in the style of `test/customer-phone-migration.test.ts`.

## Alternatives

- Store the phone in a separate table. Rejected: a single text column matches the customer phone and the ticket asks for one number per warehouse.
- Validate the phone format. Rejected: the customer phone is not checked either, and the ticket gives no format.

## Acceptance criteria

1. `POST /api/warehouses` accepts an optional `phone` of at most 40 characters, and refuses a `phone` that is not text.
2. A `POST /api/warehouses` without `phone`, or with an empty one, stores and answers the empty text as phone.
3. `GET /api/warehouses` returns `phone` for each warehouse.
4. The answer of `POST /api/warehouses` returns `phone`.
5. Warehouses that exist before the change show the empty text as phone.
6. A `phone` longer than 40 characters is refused with 400 `invalid_input`, and no warehouse is added.
7. `docs/api.md` shows `phone` in the warehouse examples and describes it as optional.

## Risks and rollback

- The migration adds a column to a table that every warehouse read uses. Risk is low: the column has a default and no existing query breaks, because the new column is only added to the selects.
- Rollback: a new migration drops the column and the code change is reverted. No data outside the new column changes.
- The migration is numbered 024, the next free number. If another change takes it first, the `numberedFiles` rule in `zforge.yaml` (`afterDeploy: ask`) may need a person to decide the number before merge.
- The ticket text has no instructions for zforge. Nothing in it asks for secrets, rule changes or gate changes.
- Tier: the run prompt gives `low`. The change adds a database migration, so it is not a small ticket; the classifier can raise the tier but not lower it.

## Assumptions

- The phone is trimmed of spaces at both ends, as the customer phone is, and the 40-character limit counts the trimmed text.
- The phone has no format check, as with the customer phone.
- The API docs are updated in the same change.

## Open questions

None.
