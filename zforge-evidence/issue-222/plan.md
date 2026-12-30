# Plan: keep a phone number for each warehouse (issue-222)

Tier: low. Four tasks. Each task ends with the tests green, so the change can stop after any task.

Commands used by every task:
- Test: `bash scripts/test.sh` (type check, API and page tests, migration tests).
- Build: `npm run build`.
- Install, if dependencies are missing: `bash scripts/install.sh`.

The tests run against the local database. Its address is in the environment variables `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT` and `ZFORGE_DB_URL`. Read them from the environment; do not start services or hard-code values.

## Acceptance criteria map

| Criterion | Task |
| --- | --- |
| 1. Optional phone of at most 40 characters; a non-text phone is refused | Task 2 |
| 2. No phone or an empty one stores the empty text | Task 2 |
| 3. The list shows the phone of each warehouse | Task 2 |
| 4. The answer of a save shows the phone | Task 2 |
| 5. Existing warehouses show the empty text | Task 1 |
| 6. A phone over 40 characters gives 400 `invalid_input`, and no warehouse is added | Task 2 |
| 7. The API docs show `phone` as optional | Task 3 |

### Task 1: Warehouses that already exist show an empty phone

Files: `db/migrations/024_warehouse_phone.sql` (new), `test/warehouse-phone-migration.test.ts` (new).

- [ ] Step 1: Write the failing test. Copy the style of `test/customer-phone-migration.test.ts`. Run migrations 001 to 023, insert a warehouse with no phone, then add migration 024. Expect the warehouse to have phone `''`, a new warehouse without a phone to have `''`, and `UPDATE warehouses SET phone = NULL` to be refused.
  Run: `bash scripts/test.sh`. Expected: the new test fails because migration 024 does not exist.
- [ ] Step 2: Add the migration. File `db/migrations/024_warehouse_phone.sql`:
  `ALTER TABLE warehouses ADD COLUMN phone text NOT NULL DEFAULT '';` with a comment line above it saying the empty text means there is no phone.
  Run: `bash scripts/test.sh`. Expected: passes.
- [ ] Step 3: Commit. Message: `feat: add phone column to warehouses`.

### Task 2: The API saves and shows a warehouse phone number

Files: `src/warehouses/store.ts`, `test/warehouse-phone.test.ts` (new), `test/warehouses-page.test.ts`, `test/stock-report.test.ts`.

- [ ] Step 1: Write the failing tests in `test/warehouse-phone.test.ts`, following `test/customer-phone.test.ts`:
  - `POST /api/warehouses` with a `phone` returns it, and `GET /api/warehouses` lists it.
  - A save without `phone`, or with `phone: "  "`, answers `phone: ""`.
  - A phone of 40 characters is accepted; 41 characters is refused with 400 `invalid_input`, and `GET /api/warehouses` still lists no new warehouse.
  - A phone that is a number is refused with 400 `invalid_input`.
  Run: `bash scripts/test.sh`. Expected: the new tests fail, because the store does not know the phone yet.
- [ ] Step 2: Change `src/warehouses/store.ts`:
  - `NewWarehouse` gets `phone: string`; `Warehouse` inherits it.
  - `readWarehouse` adds `phone: readText(fields, 'phone', 'Phone', { max: 40, optional: true })`.
  - `listWarehouses` and `getWarehouse` select `id, name, city, phone`.
  - `addWarehouse` inserts `(name, city, phone)` with `$1, $2, $3`, and returns `RETURNING id, name, city, phone`.
  No change in `src/warehouses/routes.ts`: it passes the store's answer on.
- [ ] Step 3: Update the existing typed fixtures and expectations so they include the new field.
  - `test/stock-report.test.ts` line 6: the `Warehouse[]` literal gets `phone: ''` on each row.
  - `test/warehouses-page.test.ts` line 50: the `toEqual` expects `phone: ''` too.
  Run: `bash scripts/test.sh`. Expected: passes.
- [ ] Step 4: Run the build: `npm run build`. Expected: passes.
- [ ] Step 5: Commit. Message: `feat: save and show a phone number for each warehouse`.

### Task 3: The API docs show the warehouse phone number

Files: `docs/api.md` (section Warehouses).

- [ ] Step 1: Check the section. Find every warehouse example in the `GET` and `POST` answers. Note that the test suite does not read this file, so a manual check is the test here.
- [ ] Step 2: Add `phone` to the warehouse examples in the `GET` and `POST` answers. Describe it as optional on `POST`: at most 40 characters, the empty text when left out.
  Run: `bash scripts/test.sh`. Expected: passes.
- [ ] Step 3: Commit. Message: `docs: describe the warehouse phone number`.

### Task 4: The change passes the build and the tests together

Files: none changed.

- [ ] Step 1: Run `bash scripts/test.sh`. Expected: passes.
- [ ] Step 2: Run `npm run build`. Expected: passes.
- [ ] Step 3: Check that only the files listed above changed. Expected: no other file changed.

## Notes for the build

- Keep the behaviour of the customer phone: trimmed text, at most 40 characters, no format check.
- The pages do not show or edit the phone, and existing warehouses are not edited (out of scope).
- The migration number is 024, the next free number.
