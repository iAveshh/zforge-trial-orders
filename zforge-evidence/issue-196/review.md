# Review of issue-196

Reviewed the diff against `origin/main` (README, `src/customers/countries.ts`, `src/customers/routes.ts`, three test files) for spec compliance, correctness and quality, again after the merge of the default branch.

## Spec compliance

- AC1: the list sits between the customers table and the add form, one row per country group. Tests: `customers-countries-page.test.ts`, `customers-countries.test.ts`.
- AC2 and AC3: sorted by number, then by lower-cased name with an English collator. Tested, including a non-ASCII name.
- AC4: trim and lower case form the key; the lowest id gives the spelling, whatever the order of the input. Tested.
- AC5: the numbers come from the same list as the table rows. Tested.
- AC6: no heading and no table without customers; the form stays. Tested.
- AC7: the `html` template escapes the country text. Tested.
- AC8: the handler, the customers table, the form and `/api/customers` are not changed. Existing tests pass.

## Since the last verification

The latest merge of the default branch brought zforge tooling files only. The README keeps what the default branch has, plus the one line of this change. The type check, all tests and the build passed on the merged code.

## Findings

1. Missing space after a comma in the `customersPage` signature (`src/customers/routes.ts`). Fixed and committed.
2. The header test in `test/customer-page.test.ts` reads only the first table. The expected headers are unchanged, so it still checks the customers table. No action.

No open findings. No dead code and no unrelated changes. No schema, dependency or configuration change.
