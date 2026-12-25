# Remove the unused helper shortCode (issue-106)

## Why

`shortCode` in `src/shared/text.ts` is not used anywhere in the repository. Removing it leaves less code to maintain and changes no behaviour.

## What changed

Planned: delete the `shortCode` function from `src/shared/text.ts` and delete its test cases and import from `test/text.test.ts`. No other file changes.

## How verified

Not built yet. Plan: run `bash scripts/test.sh` and `npm run build`, search the repository for remaining `shortCode` references, and check the acceptance criteria in the spec one by one.

## Risk and rollback

Low risk: a pure deletion of an unused internal helper. If an external consumer relied on it, the change would fail review or the build. Rollback is a revert of the change on this branch.

## Out of scope

Other helpers in `src/shared/text.ts` (`formatCents`, `parseHundredths`) and their tests.
