# Remove the unused helper shortCode

## Why

`shortCode` in `src/shared/text.ts` is exported, but nothing in the repository calls it. Its only other reference is its own unit test. It is dead code that the team has to keep reading and maintaining. Removing it leaves less to maintain and changes no behaviour.

## What changed

- `src/shared/text.ts`: removed the `shortCode` function and its doc comment. `formatCents` and `parseHundredths` are unchanged.
- `test/text.test.ts`: removed `shortCode` from the import and removed the one test block that exercised it. The other two tests in the file are unchanged.

No other file changed, apart from the evidence folder. No configuration, schema or dependency changed.

## How verified

- Full test suite: `bash scripts/test.sh` passed, including the typecheck. The remaining tests in `test/text.test.ts` pass.
- Build: `npm run build` passed.
- Repository search: `shortCode` no longer appears in `src/` or `test/`. The only matches are in the evidence folder.
- Public surface: the package has no barrel file or `exports` entry that re-exports `shortCode`, so no consumer loses an import.
- Security review: a read-through of the diff found no injection, authorization, secret, dependency or unsafe-execution concern. The change only deletes code.

Not verified: nothing beyond the above. No manual checks were run, because the change has no runtime behaviour.

- AC1: `src/shared/text.ts` no longer defines or exports `shortCode`; check: repository search and typecheck - passed
- AC2: `test/text.test.ts` no longer has the `shortCode` tests or import, and nothing imports `shortCode`; check: repository search - passed
- AC3: a repository-wide search for `shortCode` finds no references outside the evidence and work folders; check: repository search - passed
- AC4: the remaining tests pass with `bash scripts/test.sh`; check: `bash scripts/test.sh` - passed
- AC5: the project builds with `npm run build`; check: `npm run build` - passed
- AC6: only `src/shared/text.ts` and `test/text.test.ts` changed, apart from the evidence folder; check: diff against the base branch - passed

## Risk and rollback

- Risk: a consumer outside the repository imports `shortCode`. Mitigation: `shortCode` is internal to the `shared` module and is not re-exported from any entry point, confirmed above.
- Rollback: revert the commits on this branch. The change touches two source files only.

## Out of scope

- Removing `formatCents` or `parseHundredths`, or their tests. The ticket puts the other helpers out of scope.
- Any refactoring of the remaining code, and any change to behaviour or configuration.
