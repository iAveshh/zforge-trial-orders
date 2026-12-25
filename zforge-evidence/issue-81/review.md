# Review of issue-81 (verify stage)

## Spec compliance

- AC1: `src/warehouses/pages.ts` adds one `<p class="count">` paragraph before `<div class="table">`, after the heading. Test `shows the count paragraph once, between the heading and the table, with the number of listed warehouses (AC1, AC4)`. Met.
- AC2: `1 warehouse` for one row. Test `reads 1 warehouse with exactly one warehouse (AC2)`. Met.
- AC3: `0 warehouses` for an empty list, through the plural rule. Test `reads 0 warehouses with no warehouses (AC3)` calls `warehousesPage([])`. Met.
- AC4: the count and the table rows come from the same `warehouses` list. The test compares the number with the listed rows. Met.
- AC5: no other page, no API and no existing test changed. `bash scripts/test.sh` exited 0 and `npm run build` exited 0 (see test-result.json). Met.
- AC6: the count goes through the `html` template, and the page adds no form or link. Met.

## Correctness and code quality

- The singular and plural ternary is correct for 0, 1 and n.
- No dead code and no unrelated change in `src` or `test`. The change list (`zforge-work/changed-files.txt`) names only `src/warehouses/pages.ts` and `test/warehouses-page.test.ts`.
- The new tests use the same `startApp` helper and table parsing as the existing tests.

## Clash check with issue-82 (merged since the last verification)

- issue-82 (`zforge-evidence/issue-82/spec.md`) adds the sentence `Click a name to see the stock of a warehouse.` between the heading and the table on `/warehouses`. Both changes sit in the same place.
- No name, number or rule contradicts. Both specs' acceptance criteria hold together: the sentence stays after the heading and before the table, and its test passes.
- Layout: issue-82's design says its sentence is the first element of the content. With this change the count paragraph now comes first, so the sentence follows it. This is a deviation from issue-82's design note, not from its acceptance criteria. Left open (see below).

## Findings

- OPEN (nit, not fixed): on `/warehouses` the count paragraph is now placed before the issue-82 sentence, not directly under the heading as issue-82's design describes. Its acceptance criteria are all met and the tests pass. The order can be changed by a human if issue-82's design is to be kept literally.
- No other findings.

## Tier

Low tier. The security review is not required at this tier, so no `security.md` is written.
