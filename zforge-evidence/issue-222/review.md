# Review: warehouses can store a phone number

The change does what the spec asks. Each acceptance criterion has a test or a check in the docs, and no finding is open.

## What was checked

- **Spec:** all seven acceptance criteria (AC1 to AC7) are met. AC1, AC2, AC3, AC4 and AC6 have tests in `test/warehouse-phone.test.ts` and `test/warehouses.test.ts`. AC5 has a migration test. AC7 is checked by reading `docs/api.md`.
- **Correctness:** the new column has a default of empty text, so existing warehouses read as empty. The store reads, lists and inserts the phone with the same rules as the customer phone. The 40-character limit counts the trimmed text.
- **Tests:** the typed warehouse fixtures in the tests now carry the new field. The test command and the build passed on the last run.
- **Scope:** no unrelated changes. The warehouse pages and the routes are unchanged, as the spec asks.

## Findings

None. Nothing was changed in this stage, so nothing needed a commit.

## Notes

- Migration 025 is the number zforge gave this change. The spec and plan name 024; that is not a deviation.
- The migration test uses a temporary folder under `zforge-work/`, which is removed after each test.
