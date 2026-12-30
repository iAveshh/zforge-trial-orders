# Review

The change does what the spec asks, and the recorded test run and build both passed. One point is open for a person: the number of the database migration must be settled before merge.

## Findings

- **Migration number (open, for a person to settle before merge).** The change adds its migration as 024, the number the approved spec and plan name. The workflow for this run says 026 is the next free number. In the copy of the repository this run could read, the newest migration on the main branch is 023, and no branch fetched here adds 024 or 025. Branches that were not fetched were not checked. If another change takes 024 or 025 first, this migration fails with a duplicate-number error and the app will not start. If 026 was intended, the file needs renaming and the migration test's bounds need moving to 25 and 26. This run did not rename it: the approved spec names 024, and the spec flags a number clash for a person to decide.

## Checked

- Each acceptance criterion (1 to 7) has a test or, for criterion 7, the matching change in `docs/api.md`.
- The phone is passed to the database as a bound value, not joined into the query text.
- Every warehouse object typed for the new field has it: the stock report, the warehouse page and the warehouse tests.
- No unrelated changes in the source, tests or docs.
- The new column has a default, so existing warehouses read an empty phone.
- The test results on disk were recorded before this run. zforge runs the tests again after this run and holds the change if they fail.
