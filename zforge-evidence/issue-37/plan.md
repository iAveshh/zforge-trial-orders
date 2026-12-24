# Plan: import price list prices from CSV (issue-37)

Source: the approved spec `zforge-evidence/issue-37/spec.md`. Tier: medium. Pull request 63.

## Summary

Adds `POST /api/price-lists/:id/import`, which takes `{ "csv": "<text>" }` and sets the prices of one list from the CSV text. The work is in three parts: a pure parser that reads the file and reports every bad line, a store function that checks the product codes and writes all prices in one transaction, and the route plus its docs. Tasks run in this order, and each one leaves the tree green when it is committed.

## Conventions used in every task

- Each task writes its tests first, runs them and sees them fail, then writes the code, then runs the checks again.
- Test command: `bash scripts/test.sh` (type check, then the tests, then the invoice service tests). The tests read their database settings from the environment; do not start services and do not hard-code values.
- Build command: `npm run build`.
- Commit messages are given per task. Commits go to the PR branch only.

## Task 1: parse the CSV file (pure function)

Files:
- Create `src/price-lists/import.ts`.
- Create `test/price-lists-import.test.ts`.

Steps:
1. Write unit tests for `parseImportCsv(text: string)`, which returns `{ rows: { line: number; code: string; priceCents: number }[]; errors: { line: number; reason: string }[] }`. Cover:
   - a BOM at the start is removed; `\r\n` line ends work; one final line break adds no empty line;
   - header `code,price` (trimmed) accepted; any other first line gives an error on line 1;
   - prices `5.90` -> 590, `5` -> 500, `0.5` -> 50, `100000.00` -> 10000000 accepted; `100000.01` (above 10,000,000 cents) refused; `-1`, `1e2`, `1.234`, `1,000`, ` 5.90`, `5.90 ` and `abc` refused;
   - quoted code `"BOLT,M6",5.90` -> code `BOLT,M6`; `"A""B",1` -> code `A"B`; quoted code with spaces inside the quotes is trimmed;
   - unclosed quote, quote not followed by a comma, quote inside an unquoted code, a quote in the price field, a third field, an empty line, a spaces-only line (empty code), a code longer than 40 characters, a code with a zero byte;
   - a code that appears twice: the second line is the error;
   - errors are returned for every bad line, in line order.
2. Run `bash scripts/test.sh`. Expected: the new test file fails (module not found).
3. Implement `parseImportCsv`: split on `\n` after removing the BOM; remove one trailing `\r` per line; a single final empty piece after a final `\n` is dropped. Read each line left to right per the spec (code field quoted or unquoted, then price field with no trimming). The code, after unquoting and trimming, must be non-empty and at most 40 characters; an empty code (including a spaces-only line) is a bad line. A code containing a zero byte (`\u0000`) is a bad line with the reason "a character that is not allowed"; this is the only place the zero-byte rule is enforced, so the database never receives such a code. Duplicate codes are detected in the parser on the trimmed, unquoted code, case-sensitively; the second occurrence is the error. Price conversion uses string split on the dot and pads the fraction to two digits, with no floating point. The range check is 0 to 10,000,000 cents. Each error reason names the problem only (for example "unknown code", "wrong price", "wrong field count", "unclosed quote"); no code or price value from the file is copied into a reason or message.
4. Run `bash scripts/test.sh`. Expected: all tests pass.

Commit message: `Parse the price list import CSV`

## Task 2: store function, checks and one transaction

Files:
- Modify `src/price-lists/store.ts`: export `checkId` (no other change to its behaviour), and export a new `requirePriceList(pool, id)` that runs `checkId` and then `SELECT id FROM price_lists WHERE id = $1`, throwing `notFound('Price list')` when the row is missing.
- Modify `src/price-lists/import.ts`: add `readImportCsv(fields)` and `importPrices(pool, listId, csv)`.
- Modify `test/price-lists-store.test.ts`: store tests for the import.

Steps:
1. Write store tests first:
   - a good file sets every price and returns `{ imported: n }`;
   - a file with an unknown product code, or a bad price, saves nothing and throws 400 `invalid_input` with the lowest bad line number as `Line <n>: <reason>`;
   - a bad last line leaves the earlier good lines unsaved, and existing prices of the list are unchanged;
   - a product of the list that is not in the file keeps its price;
   - header only gives `{ imported: 0 }` and changes no price;
   - a line with a zero byte in the code is reported by the parser as a bad line (Task 1), and a bad line's message contains neither the code nor the price from the file (only the line number and reason);
   - an unknown list throws 404 `not_found`.
   Run `bash scripts/test.sh`; expected: new tests fail.
2. Implement:
   - `readImportCsv(fields)`: `csv` must be a string of at most 100,000 characters, not trimmed; otherwise `invalid('CSV must be text')` or `invalid('CSV is too long (at most 100000 characters)')`. A missing `csv` is refused as not text.
   - `importPrices(pool, listId, csv)`: parse with `parseImportCsv`; look up all parsed codes in one query `SELECT id, code FROM products WHERE code = ANY($1::text[])`; add an "unknown code" error for each parsed row whose code is missing from the result. Parser errors and lookup errors are combined into one list before picking the answer, so the reported line is the lowest line number across both kinds (spec: "the lowest-numbered bad line"); if the combined list is not empty, throw `invalid('Line <n>: <reason>')`. Then run `inTransaction(pool, ...)` from `src/db/pool.ts`: for each row, run the same `INSERT ... ON CONFLICT (price_list_id, product_id) DO UPDATE SET price_cents = EXCLUDED.price_cents` as `setPrice`; map a 23503 error to `notFound('Price list or product')`. Return `{ imported: rows.length }`.
3. Run `bash scripts/test.sh`; expected: all tests pass.

Commit message: `Import price list prices from parsed CSV rows`

## Task 3: the route and its API tests

Files:
- Modify `src/price-lists/routes.ts`: add `POST /api/price-lists/:id/import`.
- Modify `test/price-lists.test.ts`: API tests.

Route handler order (matches the spec's check order): the origin check and body size check already run before any handler. Then the handler calls `requirePriceList(pool, id)` (404 for an unknown list, before the file is read), then `readImportCsv(fields)` (400 for a bad `csv`), then `importPrices(pool, id, csv)`, and answers `{ json: { imported } }` with status 200.

Steps:
1. Write API tests first. Create products with explicit codes `BOLT-M6` and `BOLT,M6` through `POST /api/products` (copy the fixture shape and change the code). Cover:
   - AC1: `{ "csv": "code,price\nBOLT-M6,5.90\n" }` sets 590 and answers `{ imported: 1 }` with status 200;
   - AC2: an unknown code on line 3 gives 400 `invalid_input` with a message starting `Line 3: `, and no price is saved;
   - AC3: prices of products not in the file keep their value;
   - AC4: bad header, wrong field count, unclosed quote, empty line and duplicate code each give 400 with the line number and save nothing;
   - AC5: unknown list gives 404 `not_found`; a body without a `csv` string gives 400 `invalid_input`;
   - AC7: `"BOLT,M6",5.90` sets the price of `BOLT,M6`; a doubled quote stands for one quote;
   - AC8: header only gives 200 `{ imported: 0 }` and changes no price;
   - a body over 100 kB gives 413 `too_large`; a cross-site origin gives 403 `foreign_origin`; an id above `MAX_ID` in the path gives 404.
   Run `bash scripts/test.sh`; expected: new tests fail.
2. Implement the route as described above.
3. Run `bash scripts/test.sh`; expected: all tests pass.

Commit message: `Add the price list CSV import route`

## Task 4: documentation

Files:
- Modify `docs/api.md`.

Steps:
1. Add a section for `POST /api/price-lists/:id/import` after the `POST /api/price-lists/:id/prices` section. It states the request body (`{ "csv": "<text>" }`), the header line, the price format, quoted codes (the comma rule, the doubled quote), the answer `{ "imported": <n> }` with status 200, and the error rule (any bad line saves nothing; the message starts with the line number).
2. In the error table, add `POST /api/price-lists/:id/import` to the route column of the rows `invalid_input` (400), `too_large` (413), `foreign_origin` (403), `not_found` (404) and `internal_error` (500), using the same format as the existing `POST /api/price-lists/:id/prices` entries.
3. Run `bash scripts/test.sh`; expected: all tests pass (no docs test is expected to change; if one does, fix it in this task).

Commit message: `Document the price list import in the API`

## Task 5: final check

1. Run `bash scripts/test.sh`; expected: all tests pass.
2. Run `npm run build`; expected: passes. The build runs after the tests in the workflow, so it is the last check of the plan.

No commit is needed for this task unless a fix was made.

## Coverage of the acceptance criteria

| Criterion | Task |
|---|---|
| 1 import sets the price, answers 200 and `{ imported: 1 }` | 2, 3 |
| 2 unknown code or bad price gives 400 with line number and saves nothing | 1, 2, 3 |
| 3 prices not in the file keep their value | 2, 3 |
| 4 bad header, field count, quote, empty line, duplicate gives 400 and saves nothing | 1, 2, 3 |
| 5 unknown list 404, missing `csv` 400 | 2, 3 |
| 6 docs section and error table rows; `bash scripts/test.sh` passes | 4, 5 |
| 7 quoted code with comma and doubled quote | 1, 2, 3 |
| 8 header only gives `{ imported: 0 }` and changes nothing | 2, 3 |

## Risks

- Partial writes: all checks run before the write, and the writes run in one transaction; Task 2 and Task 3 tests cover a bad last line.
- Two code paths for codes (quoted and unquoted): Task 1 tests both paths and their error lines.
- Lock time: a 400-line import is one short transaction.
- Rollback: revert the commits; there is no migration.
