# Use csv-stringify for the order export (issue-104, #104)

## Why

The orders CSV export is written by hand-written quoting code that the team does not want to maintain. A known package writes the file instead, and the file stays the same.

## What changed

Planned: add `csv-stringify` as a pinned dependency; rewrite `ordersCsv` in `src/orders/csv.ts` to use it with the same columns and CRLF line endings; remove `csvField` and `csvLine`; replace their unit tests with checks on the export output. Not built yet.

## How verified

Not built yet. Plan: a byte comparison of the export against the current output for values that need quoting, the existing endpoint and ownership tests, `npm run build` and `bash scripts/test.sh`.

## Risk and rollback

Output drift is checked by the byte comparison. Rollback is a revert of the commit on the PR branch.

## Out of scope

New columns, the price-list CSV import parser, and changes to `docs/api.md`.
