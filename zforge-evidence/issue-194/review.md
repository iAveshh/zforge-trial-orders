# Review of issue-194

Reviewed the diff against the base branch against the spec, the plan and code quality.

## Acceptance criteria

All seven are met and each has a test in `test/customer-phone.test.ts`; criterion 6 is also covered by `test/customer-phone-migration.test.ts`.

## Findings

1. `test/customers-sort.test.ts`, which came from the default branch after the plan was drafted, listed the keys of a customer without `phone`, so the test command failed. **Resolved:** added `phone` to the expected keys and committed. The test command and the build pass afterwards.

No open findings.

## Merge with the default branch

The default branch added a City column, sorting by city and `citiesOf` in the customer pages and store. All are kept. The header order is Name, Short, Email, Phone, Address, City, Last order (the plan listed it without City), and the header test expects that. The new sort does not use the phone, as the spec's non-goals require.

## Quality

No dead code and no unrelated change. Reading `phone` follows the existing optional text fields. `POST /customers` and the CSV import go through `readCustomer`, so they need no handler change.
