# Review of issue-107 (verify stage)

Reviewed: `git diff main...HEAD` (src/customers/routes.ts, src/shared/text.ts, test/customer-page.test.ts, test/text.test.ts) against zforge-evidence/issue-107/spec.md.

## Spec compliance

- AC1 (header order Name, Short, Email, Address): met. Header added after Name; test "shows the header cells Name, Short, Email, Address in that order".
- AC2 (cell equals shortCode(name)): met. Cell is `shortCode(customer.name)` in the customers page row; test "shows the code of shortCode(name) for each customer".
- AC3 (Harbour Hardware gives HH): met. Test "shows HH for Harbour Hardware".
- AC4 (same code for two customers): met. Test "shows the same code for two customers whose names give the same code".
- AC5 (empty cell for name without letters or digits, page renders): met. Test with name "!!!" checks status 200 and empty cell.
- AC6 (markup escaped, code only capitals and digits): met. The cell goes through the `html` tag; test "escapes a name with markup in the Short cell" checks the code matches `^[A-Z0-9]*$`.
- AC7 (existing assertions unchanged): met. The diff to test/customer-page.test.ts only adds lines.
- AC8 (GET /api/customers unchanged): met. No change to the API handler; test "keeps the API shape".
- AC9 (test script and build pass): met. Workflow test-result.json: exit 0; test-output.txt shows 89 files and 1336 tests passed, then `npm run build` exit 0.

## Findings

1. Spec premise is wrong (open, not fixed). The spec says `shortCode` is an "existing helper" and that `test/text.test.ts` "already covers shortCode and is not changed". On main, `shortCode` does not exist. This branch adds it, and it adds tests to `test/text.test.ts`. The code does what the ticket asks; only the spec's description is inaccurate. The approved spec cannot be edited in verify, so a human should note it or correct the spec before merge.

2. Clash with issue-106 (open, not fixed). The issue-106 spec (zforge-evidence/issue-106/spec.md) deletes `shortCode` and its tests, on the basis that nothing calls it. This change now calls it from `src/customers/routes.ts`. If issue-106 merges after this change, the build breaks and the Short column is lost. Issue-106 is not in this turn's merged list, but the two changes cannot both land as written. The merge order or the scope of one of them needs a human decision.

3. No clash with the merged tickets issue-89, issue-91, issue-95, issue-103, issue-104, issue-105. Their specs cover the orders list, CSV export, sign-in and logging; none names the customers table or the Short column.

No code defect found in the diff. No fix commits were needed.
