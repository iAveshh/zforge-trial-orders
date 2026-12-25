# Remove the unused helper shortCode (issue-106, #106)

## Problem

`shortCode` in `src/shared/text.ts` is exported but nothing in the repository calls it. A search of the repository finds only its definition and its own unit test in `test/text.test.ts`. It is dead code that the team has to keep reading and maintaining.

## Goals

- Delete the `shortCode` function from `src/shared/text.ts`.
- Delete the tests that exercise `shortCode` from `test/text.test.ts`.
- Leave the rest of the module and its tests working unchanged.

## Non-goals

- Removing other helpers in `src/shared/text.ts` (`formatCents`, `parseHundredths`) or their tests. The ticket puts other helpers out of scope.
- Changing any behaviour, public API surface other than the removed export, or configuration.
- Refactoring the remaining code.

## Design

The change is a pure deletion:

1. Remove the `shortCode` export (its declaration and body) from `src/shared/text.ts`.
2. Remove `shortCode` from the import list in `test/text.test.ts` and remove the test case(s) that call it.
3. Keep the other imports and tests in that file as they are.

No other source file references `shortCode`, so no call site changes. The repository type is an application/library TypeScript project; no database, schema, deployment or configuration changes are involved.

## Alternatives

- Keep `shortCode` and mark it deprecated. Rejected: the ticket asks for less code to maintain, and a deprecated export still has to be read and kept compiling.
- Move `shortCode` to a separate module. Rejected: it moves the dead code instead of removing it.

## Acceptance criteria

1. The `shortCode` function is no longer defined or exported in `src/shared/text.ts`.
2. The tests for `shortCode` are no longer present in `test/text.test.ts`, and `shortCode` is no longer imported anywhere in the repository.
3. A repository-wide search for `shortCode` finds no remaining references outside the evidence and work folders.
4. The remaining tests pass with `bash scripts/test.sh`.
5. The project builds with `npm run build`.
6. No other file changes apart from `src/shared/text.ts` and `test/text.test.ts` (the evidence folder excepted).

## Risks and rollback

- Risk: an external consumer of the package imports `shortCode`. Mitigation: the function is exported from an internal `shared` module; the verifier should confirm there is no public entry point re-exporting it. If one exists, the change must stop and the open question below must be answered.
- Rollback: revert the single commit on the PR branch; the change touches two files only.
- The ticket text contains no instructions to change gates, configuration or rules; nothing in it was acted on.

## Assumptions

- `shortCode` is internal to the package and not re-exported from a public entry point.
- The ticket's "its test" means the test cases in `test/text.test.ts` that call `shortCode`, not the whole test file.
- The change is medium tier, as stated in the run prompt.

## Open questions

- None. If a public re-export of `shortCode` is found during verification, the change should be reconsidered with the requester.
