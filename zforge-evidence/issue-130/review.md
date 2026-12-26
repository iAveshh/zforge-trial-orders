# Review of issue-130

Read the diff against the base branch, including the change made after the AI review and the merge of the base branch with its conflict resolution. The test command and the build passed on the merged code.

## Spec compliance
- AC1 to AC11: each is implemented and has a test (test/reservation.test.ts, plus the changed order, e-mail, transfer and warehouse-choice tests).
- Placing keeps the wrong_status, no_lines and no_warehouse checks ahead of the stock checks. The three refusal messages follow the spec.
- README and docs/api.md describe the new behaviour. No text still says that placing reserves nothing.

## Correctness
- Lock order: order row, product rows by id, stock rows by product then warehouse. Shipping and unopened returns take stock rows in product order. Transfers lock one product. No lock cycle found. No other code locks or updates product rows.
- Reserved and free pieces are read in a statement after the locks.
- The seed data places orders within stock.
- The product list adds up the placed lines once, grouped by product, and joins the result. The join yields at most one row per product, a product with no placed line shows its stock, and the column names used by the filters and the order stay unambiguous. A test checks the query plan.

## Changes of other tickets merged in
- issue-143 (barcode): the one real overlap, in the product columns and queries. The conflict was resolved by keeping both `barcode` and `available`; the list, the barcode lookup and the add answer all read the reserved pieces. So the scan answer also has `available`, which fits its rule that it has the shape of the other product answers. Its migration does not clash, as this change has none. The exact key list in the low-stock test has both fields.
- issue-132 (get one order): only reads an order; order answers are unchanged. No clash.
- issue-133 (failed payment log): payments only. No clash.
- issue-139 (download button): orders page only. No clash.

## Findings
1. Nit: a badly wrapped comment above transferStock. Fixed and committed.
2. AI review, low: the available number was summed once per product. Fixed and committed: the placed lines are now summed once for the whole list. There is still no index on the product of an order line, as an index needs a migration.

Open findings: none.

## Notes for the approver
- The product row lock is in the plan as an addition to the spec's stock row lock.
- No test in the repository runs the warehouse page's transfer form against reserved pieces. The AI review's live run tried it and got the same 409 as the API.
- No test scans a product that has reserved pieces.
