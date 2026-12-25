# Remove the unused helper shortCode

## Why

`shortCode` in `src/shared/text.ts` was exported but nothing in the repository called it. Its only other reference was its own unit test. It was dead code that the team had to keep reading and maintaining. Removing it leaves less to maintain and changes no behaviour.

## What changed

- `src/shared/text.ts`: removed the `shortCode` function and its doc comment. `formatCents` and `parseHundredths` are unchanged.
- `test/text.test.ts`: removed `shortCode` from the import and removed the one test block that exercised it. The other two tests in the file are unchanged.

No other file in the code changed.

## How verified

- AC1: `src/shared/text.ts` no longer defines or exports `shortCode`; check: typecheck in `bash scripts/test.sh` and a repository search - passed
- AC2: `test/text.test.ts` no longer has the `shortCode` test or import, and nothing imports `shortCode`; check: repository search - passed
- AC3: a repository-wide search for `shortCode` finds no references outside the evidence and work folders; check: repository search - passed
- AC4: the remaining tests pass with `bash scripts/test.sh`; test file `test/text.test.ts` (its `formatCents` and `parseHundredths` tests) and the rest of the suite - passed
- AC5: the project builds with `npm run build` - passed
- AC6: the code diff touches only `src/shared/text.ts` and `test/text.test.ts`; check: diff against the base branch - passed

Manual checks: the public surface was checked by repository search. The package has no barrel file or `exports` entry that re-exports `shortCode`.

Not verified: nothing in the acceptance criteria was left unverified.

## Risk and rollback

- Risk: a consumer outside the repository imports `shortCode`. Mitigation: `shortCode` is internal to the `shared` module and is not re-exported from any entry point, confirmed by repository search.
- Rollback: revert the commit on this branch. The change touches two files only.

## Out of scope

- The other helpers in `src/shared/text.ts` (`formatCents`, `parseHundredths`) and their tests.
- Any change to behaviour, configuration or the public API beyond the removed export.
