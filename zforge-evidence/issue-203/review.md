# Review: issue-203

Reviewed the diff against main (`src/invoices/pages.ts`, `test/invoice-pieces.test.ts`) against spec.md and plan.md.

## Spec compliance
- AC1: met. The sum of `order.lines` quantities (the list the table is built from) is rendered once, before the table. Tested with lines of 5 and 7.
- AC2: met. A sum of one reads `1 piece`; tested on the whole paragraph.
- AC3: met. The line is outside the `customerView` condition; tested with the owner's session and with staff.
- Non-goals respected: no change to the printable invoice, order page, API, database or invoice service.

## Correctness and quality
- `quantity` is an integer column, so the reduce adds numbers, not strings.
- The markup matches the count line of the warehouse page. No dead code, no unrelated changes.

## Findings
None.
