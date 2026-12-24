# Review: issue-40 warehouses table and API

Scope reviewed: `git diff origin/main...HEAD` (db/migrations/007_warehouses.sql, src/warehouses/store.ts, src/warehouses/routes.ts, src/app.ts, test/warehouses.test.ts, docs/api.md). Test evidence: test-result.json (exit 0, `bash scripts/test.sh && npm run build`) and test-output.txt (19 test files, all passed; `tsc` and build exit 0).

## Spec compliance

- AC1 (table, name and city not empty, unique index on lower(name)): met by `db/migrations/007_warehouses.sql`; covered by "refuses a second warehouse whose name differs only in case" and "refuses a blank name".
- AC2 (one row, Main in Millbrook after migrations): met; covered by "has the Main warehouse in Millbrook from the start, and only that one".
- AC3 (GET returns `{ warehouses }` ordered by id, with id, name, city): met by `listWarehouses` and the GET route; covered by "lists the Main warehouse with its id, name and city".
- AC4 (POST returns 201 with the new warehouse; list shows it): met; covered by "adds a warehouse with 201, and the list shows it after Main".
- AC5 (duplicate in any letter case returns 409 name_taken, no row): met; the store maps only SQLSTATE 23505 on `warehouses_name_lower_key` to `conflict('name_taken', ...)`; covered by "refuses a name that exists in any letter case with 409 name_taken, and adds no row".
- AC6 (missing, empty or blank name or city returns 400 invalid_input, no row): met by `readText` in `readWarehouse`; covered by "refuses a missing, empty or blank name or city with 400, and adds no row".
- AC7 (over 100 characters returns 400 invalid_input): met (`max: 100`); covered by "refuses a name or city of 101 characters with 400, and accepts one of 100".
- AC8 (docs/api.md documents both calls under Warehouses): met; the error table also lists the new calls.
- AC9 (existing tests, type check and build pass): met; see test-result.json and test-output.txt.

## Correctness

- Error paths: a non-23505 error, and a 23505 on any other index, are rethrown (`isNameClash` in `src/warehouses/store.ts`). Good.
- Trimming: `readText` trims before the length check and the insert, so `North` is stored as `North`; the unique index ignores case. Matches the spec.
- Migration number: `007` is the next free number. `004_outbox.sql`, `005_returns.sql` and `006_price_lists.sql` already exist, so the spec's "004 today" is out of date. The earlier note that `005` was free was wrong. No change needed.
- Route registration in `src/app.ts` sits next to the customer routes; no existing route changed.
- No dead code found in the warehouse files. No unrelated changes in the source tree.

## Findings

None open. The migration-number note in the earlier review was a mistake, corrected above; no code or migration was changed in this stage.

## Verdict

No defect found. The change meets AC1 to AC9 as far as the tests and the read of the diff show.
