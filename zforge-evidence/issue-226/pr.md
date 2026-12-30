# Mark products that must stay cold

## Why

Some goods must stay cold, but the product list does not show which ones. Pickers in the cold room cannot tell them apart at a glance.

## What changed

Staff see the word "Cold" beside the name of each cold product on the products page.

- A product can be marked cold when it is added through the API. The mark is optional, and a product without it is not cold.
- The product list, the barcode scan and the add answer all include the mark.
- The API refuses any mark value other than true or false.
- Existing products are not cold after the change.
- The API documentation describes the new field.

## How verified

- Type check, the full test suite and the build: passed.
- Security review of the diff: scan performed, no finding.
- Code review of the diff against the main branch, including the storage place change merged from issue-223: no finding.
- AC1: Test "stores a product added without the mark as not cold" in product-cold.test.ts - passed
- AC2: Test "refuses the cold value null and adds nothing" in product-cold.test.ts - passed
- AC3: Test "returns cold in the list and in the scan answer" in product-cold.test.ts - passed
- AC4: Test "returns cold in the list and in the scan answer" in product-cold.test.ts - passed
- AC5: Test "shows Cold beside the name of a cold product only, and both marks for a cold product low on stock" in product-cold.test.ts - passed
- AC6: Test "gives existing products the mark not cold, and a new product not cold when it is left out" in product-cold-migration.test.ts - passed
- AC7: Pickers read the word "Cold" on their hand scanners - not verified

## Risk and rollback

- The change adds a database column and a new field in the public API. The spec says this is above the low risk tier. This run's tier is low, and only zforge's classifier can raise it, so the approver should check it.
- The products page was checked through its HTML text in tests, not by looking at it in a browser.
- **Not checked:** the pickers' hand scanners (AC7), which are outside this repository. The pickers check the word on their devices.
- **To undo:** remove the code and drop the `cold` column in a follow-up migration. Dropping it loses the marks, but no other data stores them, so nothing else needs restoring.

## Out of scope

- Changing the cold mark of a product that already exists. The mark is set once, when the product is added.
- Editing products, a "Cold" checkbox on the products page or on the add-product form, temperature control, and any cold-room workflow beyond the mark.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
