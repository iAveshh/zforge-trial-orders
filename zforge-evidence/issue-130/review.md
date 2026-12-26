# Review of issue-130

Read the diff against the base branch and the changed files.

## Spec compliance
- AC1 to AC11: each is implemented and has a test (test/reservation.test.ts, plus the changed order, e-mail, transfer and warehouse-choice tests).
- Placing keeps the wrong_status, no_lines and no_warehouse checks ahead of the stock checks. The three refusal messages follow the spec.
- README and docs/api.md describe the new behaviour.

## Correctness
- Lock order: order row, product rows by id, stock rows by product then warehouse. Shipping and unopened returns take stock rows in product order. Transfers lock one product. No lock cycle found. No other code locks or updates product rows.
- Reserved and free pieces are read in a statement after the locks.
- The seed data places orders within stock.

## Findings
1. Nit: a badly wrapped comment above transferStock. Fixed and committed; tests and build passed afterwards.

Open findings: none.

## Notes for the approver
- The product row lock is in the plan as an addition to the spec's stock row lock.
- The transfer form on the warehouse page uses the same function as the API; no test runs that form against reserved pieces, and no manual browser check was made.
