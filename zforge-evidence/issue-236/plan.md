# Plan: keep the opening hours of a warehouse (issue-236)

The staff see the opening hours on a warehouse's page, and the API holds them for every warehouse. The change adds one short text field, `hours`, the same way the phone number was added (migration 025). The spec's open question is settled by its default: a warehouse without hours shows the line "Opening hours: not given".

Tier: low. Four tasks, one commit each. No plan gate: the build starts when this plan is stored.

## Tasks

### Task 1: Existing warehouses have empty opening hours, and every warehouse answer shows them

Adding the column breaks the whole-answer tests at once, so the repair of those tests is part of this task.

Files:
- `db/migrations/032_warehouse_hours.sql` (new): `-- The opening hours of a warehouse. The empty text means none are given.` then `ALTER TABLE warehouses ADD COLUMN hours text NOT NULL DEFAULT '';`
- `src/warehouses/store.ts`: add `hours: string;` to the `Warehouse` interface. Add `hours` to the select list of `listWarehouses` and `getWarehouse`, and to the `RETURNING` clause of `addWarehouse`.
- `test/warehouse-hours-migration.test.ts` (new): copy the migrations up to 31, migrate, insert a warehouse named "Before" without hours; copy up to 32, check that `migrate` returns `['032_warehouse_hours.sql']`, insert "After" without hours, and check that both have `hours` `''`. Also check that `UPDATE warehouses SET hours = NULL` is refused. Pattern: `test/warehouse-phone-migration.test.ts`.
- Whole-answer tests, each gets `hours: ''` in the expected value:
  - `test/warehouses.test.ts` lines 42 and 50
  - `test/warehouse-by-id.test.ts` lines 30 and 41
  - `test/warehouses-page.test.ts` line 50
  - `test/stock-report.test.ts` lines 7 and 8 (typed `Warehouse[]` fixtures; the type check fails without them)
- `test/warehouse-hours.test.ts` (new, first part): `GET /api/warehouses` shows `hours` `''` for the Main warehouse and for a warehouse added without hours.

Test first: the migration test and the new `hours` checks fail before the change. The whole-answer tests stay green once they carry `hours: ''`.

Command: `bash scripts/test.sh`. Expected: passes.
Commit: `Add opening hours to warehouses, empty for existing ones`

### Task 2: A warehouse can be added through the API with opening hours of up to 60 characters

Files:
- `src/warehouses/store.ts`: add `hours: string;` to `NewWarehouse` and remove it from `Warehouse`, since the latter inherits it. In `readWarehouse`, read `hours: readText(fields, 'hours', 'Opening hours', { max: 60, optional: true })`. In `addWarehouse`, insert `hours` with the name, city and phone.
- `test/warehouse-hours.test.ts` (extend the file from Task 1): the new tests, each with `app.post('/api/warehouses', ...)` as in `test/warehouse-phone.test.ts`:
  - `hours` of `'Mon-Fri 7:00-16:00'`, `'x'.repeat(60)` are stored, returned by the answer and listed by `GET /api/warehouses`, and the answer is 201.
  - `hours` of surrounding spaces is trimmed before the count.
  - `undefined`, `null`, `''`, `'   '` answer `hours` `''`.
  - `'x'.repeat(61)`, `5` and `'a\u0000b'` are refused with 400 `invalid_input`, and no warehouse is added.

Test first: the new cases fail before the change, since the field is ignored.

Command: `bash scripts/test.sh`. Expected: passes.
Commit: `Accept opening hours when a warehouse is added`

### Task 3: The warehouse page shows its opening hours, or "not given"

Files:
- `src/warehouses/pages.ts`: in `warehousePage`, right after the piece count and before the table, add a plain paragraph `<p>Opening hours: ...</p>`. The value is `warehouse.hours`, or `not given` when it is empty. Do not give the paragraph the class `count`: the sum tests in `test/warehouses-page.test.ts` count that class.
- `test/warehouse-hours-page.test.ts` (new): with `startApp`, add a warehouse with `hours` `'Mon-Fri 7:00-16:00'`; its page contains `Opening hours: Mon-Fri 7:00-16:00` between the piece count and the `<div class="table">`. A warehouse without hours shows `Opening hours: not given` in the same place. Hours with `<b>` markup show escaped (`&lt;b&gt;`), as the other warehouse texts do.

Test first: the new page test fails before the change.

Command: `bash scripts/test.sh`. Expected: passes.
Commit: `Show the opening hours on the warehouse page`

### Task 4: The API document names the opening hours of the three warehouse endpoints

Files:
- `docs/api.md`, section "Warehouses": the list line (around line 143) names `hours` next to `phone`; the POST paragraph (around line 145) says `hours` is optional, trimmed, at most 60 characters, and `""` when left out or blank, and that a longer or non-text `hours` is `invalid_input` (400) with no warehouse added; the JSON example (around line 147) gains `"hours": "Mon-Fri 7:00-16:00"`; the `GET /api/warehouses/:id` row (around line 187) names `hours` (`""` when none).

Check: read the section after the edit. Every warehouse answer named in the doc lists `hours`.

Command: `npm run build`, then `bash scripts/test.sh`. Expected: both pass.
Commit: `Document the opening hours of warehouses in the API`

## Acceptance criteria map

- AC1 (POST without hours stores ""): Task 2.
- AC2 (POST with up to 60 characters stores it): Task 2.
- AC3 (longer or non-text is refused): Task 2.
- AC4 (every GET answer holds hours): Task 1.
- AC5 (page shows hours under the piece count): Task 3.
- AC6 (existing warehouses have ""): Task 1.
- AC7 (page shows "Opening hours: not given"): Task 3.
- AC8 (docs name hours in the three endpoints): Task 4.

## Notes

- Routes do not change (`src/warehouses/routes.ts`): they return what the store returns.
- Orders, products, transfers and reports read only the warehouse name, so they do not change.
- The migration file stays in `db/migrations` once it has run. A revert of the code keeps it.
- No formatting step: zforge formats the change's files.
