# Plan: Use csv-stringify for the order export (issue-104, #104)

Spec: `zforge-evidence/issue-104/spec.md` (approved for this plan stage).
Tier: medium. Tasks: 4. Branch: `zforge/issue-104`.

Pinned version: `csv-stringify` 6.9.0, exact (no range, no caret). The requester's review reports licence MIT, no dependencies, and Node 22 support; the build records these in the build summary for `pr.md`.

## Behaviour to preserve (golden vectors)

Test vectors, one value per cell, applied to a customer name (and text fields where possible): a plain value; a comma; a double quote; a line feed; a carriage return on its own; a leading `=`; a leading space; a trailing space; an empty value; and an empty export (zero orders, header only).

The API trims customer names and refuses an empty one, so the leading-space, trailing-space and empty-name vectors are written into the database directly with `UPDATE customers SET name = ...` through `db.pool` in the test setup, after the order is placed through the fixtures.

## Task 1: Capture the golden output before any change

Files:
- Modify: `test/orders-csv.test.ts`

Steps:
1. Using the CURRENT code (no edit to `src/`), render `GET /api/orders.csv` for a fixed set of orders covering every test vector above, plus the empty export.
2. Copy the exact returned strings (with `\r\n` and `\n` as they appear) into a new `describe('golden bytes', ...)` block as literal expected values. Use the fixture helpers already in the file (`newOrder`, `newProduct`, `placedOrder`, `CUSTOMER`); do not hard-code database ids. Compare by building the expected string from the known ids and dates, or compare whole bodies after a fixed insert order, whichever the helpers allow. Set the leading-space, trailing-space and empty names with `UPDATE customers SET name = ...` through `db.pool`.
3. Keep `csvField`/`csvLine` imports for now; they are removed in Task 3.
- Run: `bash scripts/test.sh`
- Expected: passes on the current code (the golden block matches the current output).
- Commit message: `Pin the order CSV bytes before the csv-stringify change`

## Task 2: Add csv-stringify as one pinned dependency

Files:
- Modify: `package.json` (add `"csv-stringify": "6.9.0"` to `dependencies`, no range)
- Modify: `package-lock.json` (by hand, as follows; `scripts/install.sh` runs `npm ci`, which never writes the lock file and stops when it does not match `package.json`, so the lock file must already match)

Steps:
1. In `package.json`, add `"csv-stringify": "6.9.0"` to `dependencies`.
2. In `package-lock.json`, add `"csv-stringify": "6.9.0"` to `packages[""].dependencies`, and add this entry under `packages`:
   ```json
   "node_modules/csv-stringify": {
     "version": "6.9.0",
     "resolved": "https://registry.npmjs.org/csv-stringify/-/csv-stringify-6.9.0.tgz",
     "integrity": "sha512-6b3e29CILFfSQ2nDRuZMRROzQOpPuJ+s8zPB5H7eK5ncXBbFOyVuRLU5Sx/zAUmVri3Ly49GyC8NEme4SVSAbA==",
     "license": "MIT"
   }
   ```
   The integrity value comes from the review comment. `npm ci` checks the downloaded tarball against it: a mismatch stops the install, and the build does not work around it. If the registry fetch is refused by the network limit, the install reports it; stop and report it.
3. Run `bash scripts/install.sh`.
4. Read `node_modules/csv-stringify/package.json` with the file tool and check its `version` (6.9.0), `license` (MIT), `dependencies` (none) and `engines.node` (must admit Node 22). If any of these differs, stop and report it; do not change the pin without a spec update.
- Run: `bash scripts/install.sh`
- Expected: passes.
- Record: version, licence, dependencies and Node 22 support, as read in step 4, in the build summary. The verify stage writes them into `pr.md` (criterion 5); this run does not write `pr.md`.
- Commit message: `Add csv-stringify as a pinned dependency for the order export`

## Task 3: Write the export with csv-stringify and remove the hand-written code

Files:
- Modify: `src/orders/csv.ts`
- Modify: `test/orders-csv.test.ts`

Steps:
1. In `src/orders/csv.ts`, import the synchronous API from the package subpath `csv-stringify/sync` (ESM, as the project is `"type": "module"`). Replace the `ordersCsv` body with a call that maps each `OrderExportRow` to the six values in this order: `String(row.id)`, `row.customerName`, `row.status`, `row.createdAt.toISOString().slice(0, 10)`, `row.deliveryDate ?? ''`, `formatCents(row.totalCents)`.
2. Options (the golden test in Task 1 decides the bytes; any difference is a blocker, not a reason to add code around the package): header row on; `columns` = `order`, `customer`, `status`, `created`, `delivery`, `total`; record delimiter CRLF (`record_delimiter: 'windows'`, which is `\r\n`); `quoted_match: /[\r\n]/`. With the package defaults, a line feed or a carriage return on its own is not quoted, which differs from the current code; `quoted_match` is a documented option of the package that makes it quote those values, so the output matches the current bytes. Keep all other options at the package defaults.
3. Delete `csvField` and `csvLine`.
4. In `test/orders-csv.test.ts`: remove the `csvField`/`csvLine` import and the unit tests that call them (`leaves a plain value unchanged`, `does not change a leading =`, `quotes a comma, a quote, a carriage return and a line feed`, `ends each line with CRLF...`, `parses back the tricky values`). Replace them with checks on `ordersCsv(rows)` output for the same vectors (build `rows` as plain objects in the `OrderExportRow` shape). The `formats an order with no lines as 7.50` test and the API documentation test stay.
5. Keep the endpoint tests (headers, rows, ownership) and `test/access-ownership.test.ts` unchanged.
- Run: `bash scripts/test.sh`
- Expected: passes. The golden block from Task 1 must match byte for byte. Any difference is a blocker: stop, do not add a workaround in `src/`, and report the vector and both outputs so the spec can be updated.
- Commit message: `Write the order export with csv-stringify`

## Task 4: Verify build, search and criteria

Steps:
1. Search `src/` for `csvField` and `csvLine` with the file search tool. Expected: no matches.
2. Confirm `src/orders/csv.ts` imports `csv-stringify`.
3. Confirm the response headers are unchanged (`content-type: text/csv; charset=utf-8`, `content-disposition: attachment; filename="orders.csv"`), covered by the existing endpoint test.
- Run: `npm run build`
- Expected: passes.
- Run: `bash scripts/test.sh`
- Expected: passes.
- Commit only if Task 4 changed a file; otherwise no commit. If committing: `Check the csv-stringify export against the spec`

## Acceptance criteria mapping

1. `GET /api/orders.csv` uses `csv-stringify` — Task 3 (steps 1, 3), Task 4 steps 1–2.
2. Byte-identical endpoint body for the test vectors — Task 1 (golden capture), Task 3 (golden must match).
3. Content type and content-disposition unchanged — Task 3 step 5 (existing endpoint test), Task 4 step 3.
4. Ownership unchanged — Task 3 step 5 (`test/access-ownership.test.ts` untouched, must pass).
5. Pinned `csv-stringify` 6.9.0 in `dependencies`, licence and Node 22 support recorded — Task 2.
6. `npm run build` and `bash scripts/test.sh` pass — Task 4.

## Notes

- Formatting: zforge formats the change's files; no formatting step is planned.
- Local-service variables (`ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`, `ZFORGE_DB_URL`) are read from the environment by the tests; nothing here starts services or hard-codes their values.
- No change to `docs/api.md`, routes, or the price-list import.
- Rollback: revert the PR branch commit(s); the previous hand-written code restores the same output.
