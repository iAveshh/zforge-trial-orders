# Review (issue-187)

Read: `git diff main...HEAD` for `src/` and `test/`, against spec.md and plan.md.

## Acceptance criteria

All seven are met, each with a test in `test/products-weight-display.test.ts`; criteria 1 to 4 are also covered in `test/text.test.ts`.

## Correctness and quality

- `formatWeight` rounds half up in whole numbers; the unit is chosen from the stored grams, so 999 stays "999 g". Inputs are validated whole numbers from 0 to 10,000,000.
- The products table is the only display changed. The product form and the API are unchanged.
- No dead code. No schema, dependency or configuration change.
- The diff follows the plan.

## Findings

1. Fixed and committed: the build had removed a space in the unrelated `parseHundredths` doc comment in `src/shared/text.ts`. Restored.

## Open findings

None in this change.

## Test runs in this verify run

Dependencies were missing, so `bash scripts/install.sh` was run first. Three runs of `bash scripts/test.sh` on the fixed code, before the commit:

1. Six tests failed, in `test/orders.test.ts` (order list sorting) and `test/orders-csv.test.ts`: orders came out in an order that did not follow their ids.
2. One test failed, in `test/shutdown.test.ts`: it measured 2886 ms where more than 4000 ms was expected.
3. All passed (131 test files with 1800 tests, then the 44 invoice-service tests).

`npm run build` passed. The failures were in files this change does not touch and differed between runs. An unsteady clock on this machine is strongly indicated, not proven: the shutdown test ran for 6423 ms by vitest's own timing while the wall-clock difference it measured was 2886 ms, and the printed start time and duration of one run put its end after the printed start of the next (runs 1 and 2, runs 2 and 3). A wall clock stepping backwards would also put orders out of id order if the list sorts by a timestamp; that sorting was not checked. These tests may fail again in a later run.
