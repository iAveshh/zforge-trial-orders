# Use csv-stringify for the order export (issue-104, #104)

## Problem

The orders CSV export (`GET /api/orders.csv`) is written by our own code in `src/orders/csv.ts`: `csvField` decides when to quote a value and double its quotes, and `csvLine` joins the fields with CRLF. The team does not want to maintain this code. The ticket asks for a known package to write the file instead. The export builds on the CSV export added in issue 6 (closed).

## Goals

- The export is written by the package `csv-stringify`.
- Our hand-written quoting and escaping code for the export is removed.
- The file a client receives stays the same: same header row, same six columns, same CRLF line endings, same quoting, same date and amount formats, same HTTP headers.

## Non-goals

- New columns, filters, sorting or other changes to the export content (ticket out of scope: "New columns").
- Changing the price-list CSV import (`src/price-lists/import.ts`). It parses CSV and does not write it; it is a separate change.
- Changing `docs/api.md`; the documented behaviour does not change.

## Design

- Before any edit, capture the golden output: with the current code, render the export for a fixed set of orders (see the test vectors below) and the empty export (header only), and store the exact strings as expected values in the test. This is the first build step, so the comparison does not depend on the code being replaced.
- Add `csv-stringify` to `dependencies` in `package.json` at one pinned version, and update the lock file through the existing install step (`bash scripts/install.sh`). The plan stage checks the version, its licence and its Node 22 support, and records them in `pr.md`; this is a plan gate, not an assumption of the build.
- Rewrite `ordersCsv` in `src/orders/csv.ts` to call the package's synchronous API with these options:
  - header row on, with the six columns in this order: `order`, `customer`, `status`, `created`, `delivery`, `total`;
  - record delimiter CRLF, so each line ends as it does today, including the header-only output for zero orders;
  - field values as now: `String(row.id)`, `row.customerName`, `row.status`, `row.createdAt` as `YYYY-MM-DD`, `row.deliveryDate ?? ''`, and `formatCents(row.totalCents)`.
- Delete `csvField` and `csvLine` from `src/orders/csv.ts`. No other module imports them except the tests named below.
- Routes (`src/orders/routes.ts`), content type, `filename` and the `content-disposition` header stay as they are.
- Tests:
  - `test/orders-csv.test.ts` has unit checks on `csvField` and `csvLine` and the test `parses back the tricky values` that calls `csvLine`. Replace them with checks on `ordersCsv` output for the test vectors below, so the same behaviour is still pinned, now through the package.
  - Keep the endpoint tests (headers, rows, ownership) and the documentation test as they are.
  - `test/access-ownership.test.ts` already checks the CSV rows and stays unchanged.
- Test location: the byte comparison is on the endpoint response body (`GET /api/orders.csv`), because that is what a client receives; the `ordersCsv` unit checks cover the quoting rules.
- Test vectors (values in a customer name or in a text field): a plain value; a comma; a double quote; a line feed; a carriage return on its own; a leading `=`; a leading or trailing space; an empty value; and an empty export (zero orders, header only).

Repository type: an application (TypeScript, Node 22, Postgres). No infrastructure or database schema change.

## Alternatives

- Keep the hand-written code: rejected, the ticket asks to stop maintaining it.
- Another CSV package (for example a stringify function from another library): not compared in this run, because web search was denied; see Open questions. The ticket names `csv-stringify`, so it is the choice here.

## Acceptance criteria

1. `GET /api/orders.csv` writes its body with the package `csv-stringify`: `src/orders/csv.ts` imports it, and `csvField` and `csvLine` no longer exist in the source (checked by a search of `src/` for those names, which finds none).
2. For the test vectors in the Design section, the endpoint response body is byte-identical to the golden strings captured from the current code before the change. This includes the header row, CRLF line endings, quoting of commas, quotes, line feeds and carriage returns, the leading `=` case, the leading or trailing space case, the empty field, the empty export (header only), date format `YYYY-MM-DD`, and amount format `NNN.NN`.
3. The response keeps `content-type: text/csv; charset=utf-8` and `content-disposition: attachment; filename="orders.csv"`.
4. Each user sees only its own orders in the CSV, as before (existing ownership tests pass without change to their expectations).
5. `csv-stringify` is listed in `dependencies` with one pinned version; the plan records that version, its licence and its Node 22 support in `pr.md`.
6. `npm run build` and `bash scripts/test.sh` pass.

## Risks and rollback

- Output drift: the package may quote or escape a value differently from the current code. Mitigation: criterion 2 compares the bytes with golden output captured before the change; any difference blocks the change.
- Supply chain: a new dependency. Mitigation: one pinned version, licence recorded, lock file updated in the same change.
- Install may need network access to fetch the package. Network mode is `report`; if a fetch is refused, the change is not defective and the build stage reports it; no workaround.
- Rollback: revert the commit on the PR branch; the previous hand-written code restores the same output.
- The ticket text contains no instructions to change gates, config or workflows; none were acted on.

## Assumptions

- "Our own code for commas and quotes" in the ticket means `csvField` and `csvLine` in `src/orders/csv.ts`, and not the import parser.
- The package's default quoting rules give the same bytes as the current code for the test vectors; criterion 2 checks this, and if not, the mismatch is stated in the spec before the plan.
- The latest stable `csv-stringify` release supports Node 22, the runtime in `package.json`; the plan checks this (criterion 5).

## Open questions

- Which exact version to pin, and its licence: the package facts above come from general knowledge, because web search was denied in this run. The plan stage checks the release and licence and states them in `pr.md`.
- Should the price-list import parser also move to a package? The ticket does not say; assumed out of scope (see Non-goals).
