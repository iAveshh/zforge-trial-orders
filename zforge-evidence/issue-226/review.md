# Review: mark products that must stay cold

Result: the change does what the ticket asks. No problem was found that needed a code change, so nothing was fixed in this review.

## Spec compliance

- AC1 (add with optional `cold`, default not cold): covered by the tests "stores a product added without the mark as not cold" and "keeps true and false as given".
- AC2 (refuse any other `cold` value): covered by the test that refuses null, a text value and a number, and adds nothing.
- AC3 (list returns `cold`): covered by the test "returns cold in the list and in the scan answer".
- AC4 (scan returns `cold`): covered by the same test, which checks the scan answer.
- AC5 (products page shows "Cold" beside cold products only): covered by the products page test, which also checks a product that is both cold and low on stock.
- AC6 (existing products are not cold after the migration): covered by the migration test.
- AC7 (pickers can read "Cold" on their hand scanners): no test can prove this. It is left for the pickers to check on their scanners, as the person on the pull request asked.

## Correctness

- The migration adds the column with a default of false and a not-null rule, so existing rows and new rows without the value are not cold.
- The insert in `addProduct` writes the mark, and the shared column list returns it in the list, scan and add answers.
- Anything other than true or false is refused with `invalid_input` before the product is saved.
- The page line puts "Cold" after the name and before "Low stock". Both show for a product that is both.
- The person's requests on the pull request: the pickers' check is kept as its own criterion (AC7), worded as the spec has it ("can read"), and the page has no checkbox.

## Code quality

- No dead code and no unrelated changes in the source files.
- The one existing test that lists the product fields (`test/low-stock.test.ts`) was updated for the new field.
- The API documentation (`docs/api.md`) gets the new field and one sentence on what it means.

## Open for a person

- Migration number: this change uses 030, as the ticket and the spec say. The run note says the next free number is 031. Before merge, confirm that no other change has taken 030.
- Risk tier: the spec's risk section says the tier should be raised, because the change adds a migration and a public API field. The tier is set by zforge's classifier, not by this review, so the human reviewer should check it.
