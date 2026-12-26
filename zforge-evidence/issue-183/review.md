# Review of issue-183

Scope: the diff of the branch against origin/main (src, test, README), read against spec.md.

## Spec compliance
- AC1 to AC9 are each met and each has a test in test/order-page-unusual.test.ts, with the pure rule also covered in test/unusual.test.ts.
- The rule follows the approved spec: more than 10 times the largest quantity of one product on one placed or shipped order. The fixed 1,000-piece rule from a comment is not built.
- README has the one line the spec asks for, with a test in test/docs.test.ts.

## Correctness
- sum of an integer column is int8; the parser in src/db/pool.ts turns it into a number, so largestBefore matches its type. No history gives max = NULL, which returns no warning.
- The draft lines are added up by product id; the earlier orders are grouped by order and product.
- The current order is left out of the history; the query runs for drafts only.
- orderPage has one call site, so no other view of a draft misses the warning.

## Code quality
- The rule is a small pure function, the query sits in the order store. No dead code and no unrelated change found.

## Findings
No defects found. No code was changed in this stage.

## Notes (not defects)
- Known limits of the rule (a placed mistake raises the limit; no warning without history) are recorded in the spec under Risks.
- The look of the warning block was not checked in a browser.
