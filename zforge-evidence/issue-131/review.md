# Review of issue-131

Scope: the diff against main (source, migration 022, docs, tests), read against spec.md and plan.md, and checked again after main was merged in with the changes of issue-130, issue-132 and issue-158.

## Acceptance criteria

All 12 are met and each has a test.

- AC1, AC3: test/payments.test.ts "charges once and splits the amount in proportion, in ascending invoice id".
- AC2: test/payments-split.test.ts and "splits by what is still open after an earlier part payment".
- AC4: the same charge-once test (open after the first payment, paid after the rest).
- AC5, AC6, AC7: "refuses in a fixed order" and "refuses input that is not valid".
- AC8: the declined and error cases of "records a ... charge for each share".
- AC9: the three tests of "payments at the same moment", and test/invoices.test.ts "takes the money once when two payments arrive together" for two single payments.
- AC10: test/payments-open.test.ts "charges what is open, keeps the shape of the answer and then refuses".
- AC11: "shows what was paid and what is open, to staff and to the customer".
- AC12: "is refused for a customer and without a session".

## Correctness

- Both payment calls lock the invoice rows before summing payments in a separate statement; the shared call locks in ascending id.
- The split uses BigInt and cannot give a share above the open amount when the amount is not above the open sum.
- A declined or failed attempt is committed before the error is thrown.
- No other code reads the payments table or assumes one succeeded payment per invoice.

## Merge with other tickets

The conflicts were in docs/api.md, src/invoices/pages.ts and test/docs.test.ts. The resolution keeps both sides.

- issue-158: the invoice page shows the full address below the name and also the Paid and Open amounts and the open amount on the button.
- issue-132: GET /api/orders/:id stays in the not_found and internal_error rows next to POST /api/payments. The new payment call is not open to customer accounts, so the customer access rule is unchanged by it.
- issue-130: stock reservation touches no payment or invoice rule, adds no migration and no error code used here. No clash of names or numbers found.

The test script (type check, 1700 vitest tests, 44 pytest tests) and the build passed on the merged code in this run.

## Differences from the spec

- The migration is 022, not 021: 021 is taken on main by the barcode migration. The plan records this.
- The payment failed log line, one for each share, comes from the plan revision (a change merged on main).

## Findings

No defect found; nothing changed in the code and nothing left open.

## Known limits, accepted in the spec

- A repeated part payment charges again while enough is open.
- The charge happens inside the database transaction, so the named invoices stay locked while the provider answers.
- A code-only rollback after a part payment would charge whole totals again.
