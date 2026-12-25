# Review

## Spec compliance

- AC1 (header order Name, Short, Email, Address): met. `src/customers/routes.ts` adds `<th>Short</th>` directly after `Name`. Test: `test/customer-page.test.ts` "shows the header cells Name, Short, Email, Address in that order".
- AC2 (cell equals `shortCode(name)`): met. The cell is `shortCode(customer.name)`. Test: "shows the code of shortCode(name) for each customer".
- AC3 (Harbour Hardware gives HH): met. Test: "shows HH for Harbour Hardware".
- AC4 (same code for two customers): met. Test: "shows the same code for two customers whose names give the same code".
- AC5 (no letters or digits gives empty cell, page renders): met. Test: "shows an empty Short cell for a name with no letters or digits".
- AC6 (markup escaped, code only capitals and digits): met. The cell uses the `html` tag, and the test "escapes a name with markup in the Short cell" checks both points.
- AC7 (existing assertions and forms unchanged): met. The diff to `test/customer-page.test.ts` only adds an import and a new `describe` block.
- AC8 (`GET /api/customers` unchanged): met. Test: "keeps the API shape: no short key in the customers of GET /api/customers". `listCustomers` and the API route are untouched.
- AC9 (`bash scripts/test.sh` and `npm run build` pass): met on the current tree. `bash scripts/test.sh` gives 89 files and 1336 tests passing, with typecheck clean. `npm run build` completes without errors. The recorded `test-output.txt` from the workflow shows two TS2305 errors (`shortCode` not exported). That run predates commit de2cce6 ("Restore shortCode helper with its tests"), and the current `src/shared/text.ts` exports `shortCode`. The workflow reruns the tests after this run.

## Correctness

- `shortCode` uses `/[\p{L}\p{N}]+/gu`, takes the first code point of up to four words, and uppercases it. Empty input returns `''`. No defect found.
- The `[...word][0]!` non-null assertion is safe because `match` only returns non-empty runs.
- No dead code, no unrelated changes in `src/` or `test/`.

## Open findings (not fixed, not committed)

1. Spec Design says `test/text.test.ts` "already covers `shortCode` and is not changed". On this branch it is changed: the restore commit added a `shortCode` test there. The added tests are correct, and the change is kept. Open: the spec text is out of date and is not edited here.
2. Spec Non-goals and Design say `shortCode` is an existing helper that must not change. On `main` the helper does not exist; this branch adds it in `src/shared/text.ts` (commit de2cce6). The behaviour matches the ticket's description. Open: the spec wording is out of date and is not edited here. The reviewer should confirm that adding the helper, rather than reusing an existing one, is intended.

## Result

No code defect found. Two spec-wording mismatches are recorded as open above.
