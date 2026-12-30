# Review: mark products that must stay cold

Result: the change does what the ticket asks. No problem was found, so no code was changed in this review.

## Spec compliance

- AC1 (a product added without the mark is not cold; `true` and `false` are kept): covered by "stores a product added without the mark as not cold" and "keeps true and false as given" in the new product tests.
- AC2 (any other value is refused): covered by the test that refuses `null`, a text value and a number, and checks that nothing is added.
- AC3 (the product list returns the mark): covered by "returns cold in the list and in the scan answer".
- AC4 (the barcode scan returns the mark): covered by the same test, which checks the scan answer.
- AC5 (the products page shows "Cold" beside cold products only): covered by the products page test, which also checks a product that is both cold and low on stock.
- AC6 (existing products are not cold after the migration): covered by the migration test.
- AC7 (the pickers can read "Cold" on their hand scanners): no test can show this. The pickers check it on their scanners, as the spec and the pull request comment ask.

## Correctness

- The migration adds a column that cannot be empty and defaults to false, so existing and new rows without a value are not cold.
- The insert in the add-product code writes the mark. The shared column list returns it in the list, scan and add answers.
- Any value other than `true` or `false` is refused with `invalid_input` before anything is saved.
- The page puts "Cold" after the name and before "Low stock". A product that is both shows both.
- The pull request comment is respected: the pickers' check is its own criterion (AC7), and the page has no checkbox.

## Code quality

- No dead code and no unrelated changes in the source files.
- The one existing test that lists the product fields was updated for the new field.
- The API documentation gets the new field and one sentence on what it means.

## Open for a person

- The risk tier: the spec says the change is above the low tier, because it adds a database migration and a public API field. The tier comes from zforge's classifier, so the human reviewer should check it.
