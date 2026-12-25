# Review: issue-104 (csv-stringify for the orders export)

Reviewed: `git diff origin/main...HEAD` for `src/orders/csv.ts`, `test/orders-csv.test.ts`, `package.json`, `package-lock.json`, read against `zforge-evidence/issue-104/spec.md`.

## Spec compliance

- AC1 (package used, helpers removed): met. `src/orders/csv.ts` imports `csv-stringify/sync`; a search of `src/` for `csvField` and `csvLine` finds no match (only spec and plan text under `zforge-evidence/`).
- AC2 (byte-identical body): met. Test `golden bytes` / `writes every vector byte for byte, newest order first` and `is the header alone for an empty export` pass in `test-output.txt`. The expected strings equal what the old `csvField`/`csvLine` code produced (checked by reading the old code from `origin/main`: quote on `,` `"` CR LF, double inner quotes, CRLF per row).
- AC3 (headers): met. Test `is sent as an attachment named orders.csv` passes; route code is unchanged.
- AC4 (ownership): met. `test/access-ownership.test.ts` is unchanged and passes.
- AC5 (pinned dependency): met. `package.json` has `"csv-stringify": "6.9.0"` with no range; `package-lock.json` adds the entry with `integrity` and `license: MIT`.
- AC6 (build and tests): met. `bash scripts/test.sh && npm run build` exit 0; 84 files and 1295 tests passed.

## Correctness

- `record_delimiter: 'windows'` gives CRLF, including the header-only output for zero orders (golden test).
- `quoted_match: /[\r\n]/` makes CR and LF quoting explicit, so a bare CR or LF in a value is quoted as before (golden vectors `a\nb`, `a\rb`).
- Field values are built as in the old code: `String(row.id)`, `row.customerName`, `row.status`, `createdAt` as `YYYY-MM-DD`, `deliveryDate ?? ''`, `formatCents(totalCents)`.
- Column order `order, customer, status, created, delivery, total` is set through `columns`.
- No finding that blocks the change.

## Code quality

- No dead code: `csvField` and `csvLine` are deleted; no other importer existed.
- No unrelated changes in the diff: the stat covers only the source, the test, the manifest and lock file, and the evidence folder.
- Nit (not fixed, does not block): the test name `formats an order with no lines as 7.50` tests `formatCents(750)` and does not match its name. It predates this change (it sits in the unit block that was kept). Left open; out of scope for this change.

## Findings

| # | Finding | Severity | Resolution |
|---|---------|----------|------------|
| 1 | Test name `formats an order with no lines as 7.50` does not describe its check | nit | Open, not fixed: pre-existing, not part of this change |

No blocking findings. No code was changed in this stage, so nothing was committed here.
