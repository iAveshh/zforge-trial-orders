# Review: issue-40 warehouses table and API

Scope reviewed: `git diff origin/main...HEAD` (db/migrations/007_warehouses.sql, src/warehouses/store.ts, src/warehouses/routes.ts, src/app.ts, test/warehouses.test.ts, docs/api.md).

## Spec compliance

- AC1 (table, name and city not empty, unique index on lower(name)): met by `db/migrations/007_warehouses.sql`.
- AC2 (one row, Main in Millbrook after migrations): met; covered by `test/warehouses.test.ts` "has the Main warehouse in Millbrook from the start, and only that one".
- AC3 (GET returns `{ warehouses }` ordered by id, with id, name, city): met by `listWarehouses` and the GET route; covered by "lists the Main warehouse...".
- AC4 (POST returns 201 with the new warehouse; list shows it): met; covered by "adds a warehouse with 201...".
- AC5 (duplicate in any letter case returns 409 name_taken, no row): met; the store maps only SQLSTATE 23505 on `warehouses_name_lower_key` to `conflict('name_taken', ...)`; covered by "refuses a name that exists in any letter case...".
- AC6 (missing, empty or blank name or city returns 400 invalid_input, no row): met by `readText` in `readWarehouse`; covered by "refuses a missing, empty or blank name or city...".
- AC7 (over 100 characters returns 400 invalid_input): met (`max: 100`); covered by "refuses a name or city of 101 characters...", which also checks the 100-character boundary is accepted.
- AC8 (docs/api.md documents both calls under Warehouses): met; the errors table also lists the new calls.
- AC9 (existing tests, type check, build pass): met; see test-result.json (exit 0) and test-output.txt (215 tests passed, `tsc` and build exit 0).

## Correctness

- Error paths: a non-23505 error and a 23505 on another index are rethrown (checked in `isNameClash`). Good.
- Trimming: `readText` trims before the length check and the insert, so `North` is stored as `North`, and the unique index ignores case. Matches the spec.
- Route registration in `src/app.ts` sits next to the customer routes; no existing route changed.
- No dead code found in the warehouse files.
- No unrelated changes in the source tree.

## Findings

1. **Migration number (open, not fixed).** The file is `db/migrations/007_warehouses.sql`. The spec says to use the next free number when the change is built: `004` was the free number when the spec was drafted, but `004_outbox.sql` now exists on main, so the next free number is `005`. The runner accepts gaps, and the tests pass with 007, so this is not a defect of the running code. Renaming is a change to the migration, and the spec says the number is moved "before merge". Status: open. The human reviewer or the next build should move it to `005` (or confirm 007 is intentional, for example to leave 005 and 006 for in-flight changes) before merge.

## Verdict

No defect found in the code. One open finding (migration number), which does not affect behaviour or tests.
