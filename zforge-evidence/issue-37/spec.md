# Import price list prices from CSV (issue-37, #37)

## Problem

A large price list has about 400 prices, and typing them one by one through the API is slow. Staff need to fill a price list from a file in one request.

## Goals

- `POST /api/price-lists/:id/import` takes `{ "csv": "<text>" }` and sets the prices of the list from the CSV text.
- The CSV has a header line `code,price`, then one line per product: the product code and the price in money units with at most two decimals (for example `BOLT-M6,5.90`).
- A successful import stores every line and answers `{ "imported": <number of lines> }` with status 200.
- An import that has any bad line stores nothing and answers 400 with the number of the first bad line.

## Non-goals

- Uploading a file through a web page (the ticket puts this out of scope).
- Removing prices: prices of the list that are not in the file stay as they are.
- Importing customers, products or price lists themselves.
- Exporting a price list as CSV.
- Quoted CSV fields (a comma or a line break inside a value) and other separators than a comma; a line with a quoted field is a bad line.

## Design

- New route `POST /api/price-lists/:id/import` in `src/price-lists/routes.ts`, handled by a new function in `src/price-lists/store.ts` (or a sibling module `src/price-lists/import.ts`). It reuses `checkId`-style id checks and returns `notFound('Price list')` for an unknown list.
- Parsing (pure function, unit-tested): a leading UTF-8 byte order mark (`\uFEFF`) is removed; the text is split on `\n` and a trailing `\r` is removed from each line. One final line break at the end of the text is allowed and does not make an empty line. Line 1 must be exactly `code,price` after trimming; otherwise 400 with line 1. Every later line must have exactly two comma-separated fields. Any other empty line is a bad line.
- The `csv` field is read with its own limit, not the 200-character `readText` default: it must be a string of at most 100,000 characters, and the body limit (100 KB, `too_large`, 413) applies before it. A missing or non-string `csv` gives 400 `invalid_input`.
- Code: trimmed, non-empty, at most 200 characters (the `products.code` column is `text NOT NULL UNIQUE`). It must match an existing product code exactly; an unknown code is a bad line.
- Price: a decimal string matching `^\d{1,8}(\.\d{1,2})?$` (no sign, no exponent, no thousands separator). Converted to whole cents without floating point (split on the dot, pad the fraction to two digits). It must be from 0 to 10,000,000 cents, the same range as `POST /api/price-lists/:id/prices`.
- A code that appears twice in the file is a bad line (the second occurrence), because the file would otherwise set one price two ways.
- Product codes are looked up in one query before any write. All checks run before the write step. The writes run in one `inTransaction` helper call from `src/db/pool.ts`, on the one client it passes, with the same `INSERT ... ON CONFLICT (price_list_id, product_id) DO UPDATE` used by `setPrice`. Any error inside the transaction rolls it back. A foreign-key failure (23503) inside the transaction is mapped to 404 `not_found` as `setPrice` does, since the products were checked just before.
- Check order: origin check (403 `foreign_origin`), then body size (413 `too_large`), then the list id (404 `not_found`), then the file (400 `invalid_input`).
- `checkId` in `store.ts` is exported for reuse, or the same range check is repeated; either way the id is refused before the database sees it.
- The bad line error uses the existing `invalid()` helper, so the response is `{ "error": { "code": "invalid_input", "message": "Line <n>: <reason>" } }`. The message names the line number and the reason (unknown code, wrong price, wrong field count, duplicate code, bad header). No product or price value from the file is echoed beyond the reason.
- The request body keeps the existing 100 KB limit (`too_large`, 413). A 400-line file fits well inside it.
- `docs/api.md` gets a section for the new route, with the request, the answer and the error rules. The route is added to the error table rows that apply to it: `invalid_input` (400), `too_large` (413), `foreign_origin` (403), `not_found` (404) and `internal_error` (500), following the same format as the existing `POST /api/price-lists/:id/prices` rows.
- Tests: unit tests for the parser (header, decimals, bad lines, duplicates, line numbers) and API tests for the three acceptance criteria, including a test that a bad last line leaves earlier lines unsaved.

## Alternatives

- Accept an uploaded file (multipart): rejected, the ticket asks for JSON with a `csv` string and uploading is out of scope.
- Skip bad lines and report them: rejected by acceptance criterion 2, which says nothing of the file is saved.
- Accept a CSV with no header line: rejected to keep the format unambiguous; the ticket's example includes the header.
- Last-wins for duplicate codes: rejected, the file would hide a mistake.

## Acceptance criteria

1. `POST /api/price-lists/:id/import` with `{ "csv": "code,price\nBOLT-M6,5.90\n" }` sets the price of product `BOLT-M6` on list `:id` to 590 cents and answers 200 with `{ "imported": 1 }`.
2. A file whose line has an unknown product code, or a price that is not a valid amount in the allowed range, gets 400 with `invalid_input`, and the message starts with the number of that line (for example `Line 3: ...`). After that response no price of the file is saved, and the existing prices of the list are unchanged.
3. Prices of the list whose products are not in the file keep their value after a successful import.
4. A file with a bad header, a line with a wrong number of fields, an empty line or a duplicated product code gets 400 with the number of that line, and nothing is saved.
5. An unknown price list id gets 404 `not_found`; a body without a `csv` string gets 400 `invalid_input`.
6. `docs/api.md` describes the route, and `bash scripts/test.sh` passes with the new tests.

## Risks and rollback

- Partial writes: mitigated by validating everything before writing and by one transaction. Test AC2 and AC4 check that nothing is saved.
- Lock time on a 400-line import is small; the import runs in a single short transaction.
- Rollback: the change adds one route and one module; reverting the commit removes the route. No migration, so no data change to undo. Prices already imported stay as they are, as with any price change.
- The ticket text and the spec contain no instructions to change gates, config or secrets; nothing to note under this heading.
- Tier: medium, as in the run prompt. The change touches no billing or invoice code, so no raise of the tier appears necessary.

## Assumptions

- Product codes are matched exactly (case-sensitive), as stored in `products.code`.
- The price in the file is in the same currency unit as the existing price-list prices; the file's decimals are converted to whole cents, which is how `POST /api/price-lists/:id/prices` stores them.
- A line such as `BOLT-M6,5` is accepted as 500 cents.
- A CSV with only the header line (no price lines) is accepted and answers `{ "imported": 0 }`; it is not treated as an error.
- The 400 error keeps the existing `{ error: { code, message } }` shape; the line number is in the message, not a separate field.

## Open questions

- Should the line number also be a separate field in the error (for example `line`), so a page can highlight it? Assumed no for now; the message carries it.
- Should a header-only file answer 400 instead of `{ "imported": 0 }`? Assumed `0`.
- Should the import also accept `;` as a separator or a quoted field with a comma in the code? Assumed no; codes with commas are not allowed by the current product rules, and the format stays plain.
