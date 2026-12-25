# Plan: Remove the unused helper shortCode (issue-106, #106)

Tier: medium. Approved spec: `zforge-evidence/issue-106/spec.md`.

This is a pure deletion in two files. Each task leaves the tree green. The test command is `bash scripts/test.sh`, the build command is `npm run build`, and the install command is `bash scripts/install.sh`. No other project command is used. The tests read the database variables (`ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`, `ZFORGE_DB_URL`) from the environment; no task starts a service or sets those values.

No formatting step: zforge formats the change's files.

## Acceptance criteria mapping

| Criterion | Task |
|---|---|
| 1. `shortCode` no longer defined or exported in `src/shared/text.ts` | Task 2 |
| 2. Its tests and import are gone from `test/text.test.ts`; not imported anywhere | Task 1, Task 2 |
| 3. Repository-wide search finds no `shortCode` outside evidence and work folders | Task 3 |
| 4. Remaining tests pass with `bash scripts/test.sh` | Task 1, Task 2, Task 4 |
| 5. Project builds with `npm run build` | Task 4 |
| 6. No other file changes apart from the two files | Task 3, Task 4 |

## Task 0: Baseline (no commit)

Files: none.

1. Run `bash scripts/install.sh`. Expected: passes.
2. Run `bash scripts/test.sh`. Expected: passes, including the test `makes a short code from the first letters` in `test/text.test.ts`. This records the green baseline before any change.

## Task 1: Remove the shortCode tests and import from the test file

Why first: while `shortCode` still exists, removing its tests keeps the tree green. For a pure deletion there is no new failing test; the existing suite is the safety net, and it is checked before and after.

Files:
- Modify: `test/text.test.ts`

Steps:
1. Change line 2 from `import { formatCents, parseHundredths, shortCode } from '../src/shared/text.js';` to `import { formatCents, parseHundredths } from '../src/shared/text.js';`.
2. Delete the whole `it('makes a short code from the first letters', ...)` block (lines 14 to 18). The block holds only `shortCode` assertions, so nothing else is removed.
3. Keep the other two `it` blocks and the `describe` wrapper unchanged.
4. Run `bash scripts/test.sh`. Expected: passes; the two remaining tests run and pass, and `shortCode` is no longer referenced in the test file.

Commit message: `Remove shortCode tests and import`

## Task 2: Remove the shortCode function

Files:
- Modify: `src/shared/text.ts`

Steps:
1. Before deleting, search the repository for `shortCode` again. Expected: only `src/shared/text.ts` (definition) and `test/text.test.ts` (none after Task 1). If a public re-export is found, stop and comment on the PR as the spec says.
2. Delete lines 13 to 21: the blank line before the doc comment, the doc comment starting `/** The first letters of up to four words`, and the function through its closing `}`. Keep `formatCents` and `parseHundredths` unchanged. The file ends with the closing `}` of `parseHundredths` and one newline.
2. Run `bash scripts/test.sh`. Expected: passes.
3. Renumbering check: the tests in the file are `writes cents as an amount` and `reads an amount without rounding errors`; both still pass.

Commit message: `Remove unused shortCode helper`

## Task 3: Confirm no remaining references and no other changes

Files: none modified.

1. Search the repository (file search tool, not a shell command) for `shortCode`. Expected: no matches outside `zforge-evidence/` and `zforge-work/`.
2. Check with `git status` and `git diff --stat` against `main`. Expected: only `src/shared/text.ts` and `test/text.test.ts` changed, plus the evidence folder. The pre-existing modification to `zforge-evidence/issue-106/network.json` is evidence and is not part of this change.
3. If any other file or reference appears, stop, revert that file's change, and comment on the PR. Do not extend the change.

## Task 4: Final build and test run

Files: none modified.

1. Run `bash scripts/test.sh`. Expected: passes.
2. Run `npm run build`. Expected: passes (the build command from `zforge.yaml`, run after the tests).

## Rollback

Revert the commits of Task 1 and Task 2 on the PR branch. The change touches two files only.

## Open risk from the spec

If a public entry point re-exports `shortCode`, stop before Task 2 and answer the open question with the requester, as the spec says. The pre-design reviewer checked this and found no re-export.
