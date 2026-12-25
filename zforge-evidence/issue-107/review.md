# Review of issue-107 (verify stage)

Diff reviewed: `git diff origin/main...HEAD -- src test` (base branch main, head zforge/issue-107).

Scope: `src/customers/routes.ts` (+3 lines) and `test/customer-page.test.ts` (+62 lines, new describe block). No schema, store, API or other page changes.

## Spec compliance

- AC1 header order Name, Short, Email, Address: the `<th>Short</th>` is placed directly after `<th>Name</th>`. Covered by the header test in `test/customer-page.test.ts`.
- AC2 cell equals `shortCode(name)`: the cell is `shortCode(customer.name)`. Covered by the "shows the code of shortCode(name) for each customer" test.
- AC3 "Harbour Hardware" gives HH: covered by "shows HH for Harbour Hardware".
- AC4 duplicate codes both shown: covered by "shows the same code for two customers whose names give the same code".
- AC5 empty cell for a name with no letters or digits, page still renders: covered by "shows an empty Short cell for a name with no letters or digits".
- AC6 escaping: the value goes through the `html` template tag, which escapes it. Covered by "escapes a name with markup in the Short cell", which also checks the code matches `^[A-Z0-9]*$`.
- AC7 other cells and forms unchanged: the diff only adds lines to `test/customer-page.test.ts`; no existing assertion was edited or removed. The file passes in the test run.
- AC8 API unchanged: `listCustomers` and the `/api/customers` route are untouched; the test "keeps the API shape" asserts no `short` key.
- AC9 test and build: `bash scripts/test.sh` exit 0 (84 files, 1309 tests passed); `npm run build` exit 0.

## Correctness and code quality

- The import `shortCode` from `../shared/text.js` follows the existing import style and sits in path order.
- The test helper finds rows by the customer id link, not by name, so duplicate names cannot pick the wrong row.
- The `expect(shortCellOf(harbour.id)).toBe(shortCode('Harbour Hardware Ltd'))` line is paired with a literal `'HHL'` assertion, so it is not a tautology on its own.
- No dead code, no unrelated changes, no debug output.

## Findings

None open. No code was changed in this stage, so there is nothing to commit.
