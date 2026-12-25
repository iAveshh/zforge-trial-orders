# Plan: Use csv-stringify for the order export (issue-104, #104)

Spec: `zforge-evidence/issue-104/spec.md` (approved for this plan stage).
Tier: medium. Tasks: 4. Branch: `zforge/issue-104`.

## Open verification (not done in this run)

The package facts for `csv-stringify` (exact version, licence, Node 22 support) could not be checked here: the registry fetch was refused by the run's tool permissions. They are NOT assumed. Task 2 records them in the build evidence, and the reviewer on the plan must confirm them against the npm registry before approval. If the pinned version does not support Node 22 or is not under a permissive licence, the build stops and the spec is updated.

Pinned version: the plan requires ONE exact version (no range, no caret). The build chooses the latest stable release that supports Node 22, pins it exactly in `package.json`, and records the version, licence and Node 22 support in the build summary for `pr.md`.

## Behaviour to preserve (golden vectors)

Test vectors, one value per cell, applied to a customer name (and text fields where possible): a plain value; a comma; a double quote; a line feed; a carriage return on its own; a leading `=`; a leading space; a trailing space; an empty value; and an empty export (zero orders, header only).

## Task 1: Capture the golden output before any change

Files:
- Modify: `test/orders-csv.test.ts`

Steps:
1. Using the CURRENT code (no edit to `src/`), render `GET /api/orders.csv` for a fixed set of orders covering every test vector above, plus the empty export.
2. Copy the exact returned strings (with `\r\n` and `\n` as they appear) into a new `describe('golden bytes', ...)` block as literal expected values. Use the fixture helpers already in the file (`newOrder`, `newProduct`, `placedOrder`, `CUSTOMER`); do not hard-code database ids — compare by building the expected string from the known ids and dates, or compare whole bodies after a fixed insert order, whichever the helpers allow.
3. Keep `csvField`/`csvLine` imports for now; they are removed in Task 3.
- Run: `bash scripts/test.sh`
- Expected: passes on the current code (the golden block matches the current output).
- Commit message: `Pin the order CSV bytes before the csv-stringify change`

## Task 2: Add csv-stringify as one pinned dependency

Files:
- Modify: `package.json` (add `"csv-stringify": "<exact version>"` to `dependencies`, no range)
- Modify: lock file (updated by the install step only)

Steps:
1. Choose the exact version as described in "Open verification".
2. Run `bash scripts/install.sh` to update the lock file. Do not edit the lock file by hand.
- Run: `bash scripts/install.sh`
- Expected: passes. If a fetch is refused by the network limit, the install reports it; that is not a defect of the change and no workaround is used — stop and report it.
- Record: version, licence, Node 22 support in the build summary. The verify stage writes these into `pr.md` (criterion 5). The plan approver must confirm them against the npm registry before approving: this run could not.
- Commit message: `Add csv-stringify as a pinned dependency for the order export`

## Task 3: Write the export with csv-stringify and remove the hand-written code

Files:
- Modify: `src/orders/csv.ts`
- Modify: `test/orders-csv.test.ts`

Steps:
1. In `src/orders/csv.ts`, import the synchronous API from the package subpath `csv-stringify/sync` (ESM, as the project is `"type": "module"`). Replace `ordersCsv` body with a call that maps each `OrderExportRow` to the six values in this order: `String(row.id)`, `row.customerName`, `row.status`, `row.createdAt.toISOString().slice(0, 10)`, `row.deliveryDate ?? ''`, `formatCents(row.totalCents)`.
2. Options: header row on; `columns` = `order`, `customer`, `status`, `created`, `delivery`, `total`; record delimiter CRLF (`record_delimiter: 'windows'`, which is `\r\n`). Keep all other options at the package defaults, so quoting follows the package's rules and the golden vectors decide.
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

1. `GET /api/orders.csv` uses `csv-stringify` — Task 3 (steps 1, 3), Task 4 step 1–2.
2. Byte-identical endpoint body for the test vectors — Task 1 (golden capture), Task 3 (golden must match).
3. Content type and content-disposition unchanged — Task 3 step 5 (existing endpoint test), Task 4 step 3.
4. Ownership unchanged — Task 3 step 5 (`test/access-ownership.test.ts` untouched, must pass).
5. Pinned `csv-stringify` in `dependencies`, version/licence/Node 22 recorded — Task 2.
6. `npm run build` and `bash scripts/test.sh` pass — Task 4.

## Notes

- Formatting: zforge formats the change's files; no formatting step is planned.
- Local-service variables (`ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`, `ZFORGE_DB_URL`) are read from the environment by the tests; nothing here starts services or hard-codes their values.
- No change to `docs/api.md`, routes, or the price-list import.
- Rollback: revert the PR branch commit(s); the previous hand-written code restores the same output.
