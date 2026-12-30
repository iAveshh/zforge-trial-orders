# Mark products as cold

## Why

Some goods must stay cold, but the product list does not show which ones. Pickers in the cold room cannot tell them apart at a glance.

## What changed

Staff see a "Cold" word beside the name of each cold product on the products page.

- A product can be marked cold when it is added through the API. The mark is optional and a product without it is not cold.
- The product list, the barcode scan and the add answer all include the mark.
- The API refuses any mark value other than true or false.
- Existing products are not cold after the change.
- The API documentation describes the new field.

## How verified

- Type check and the full test suite: passed. The build: passed.
- AC1: Test "stores a product added without the mark as not cold" in product-cold.test.ts - passed
- AC2: Test "refuses the cold value null and adds nothing" (also "yes" and 1) in product-cold.test.ts - passed
- AC3: Test "returns cold in the list and in the scan answer" in product-cold.test.ts - passed
- AC4: Test "returns cold in the list and in the scan answer" in product-cold.test.ts - passed
- AC5: Test "shows Cold beside the name of a cold product only, and both marks for a cold product low on stock" in product-cold.test.ts - passed
- AC6: Test "gives existing products the mark not cold, and a new product not cold when it is left out" in product-cold-migration.test.ts - passed
- AC7: Pickers read the word "Cold" on their hand scanners - not verified

## Risk and rollback

- **Migration number (blocked):** the migration is `026_product_cold.sql`. The run named 027 as the next free number, and the approved plan says 030. The rename was blocked by the shell permission setting in this run. A person must rename it to `027_product_cold.sql`, change the three 026 references in `test/product-cold-migration.test.ts` to 027, and rerun the tests before deploy.
- The change adds a database column and a new field in the public API. The run used the low risk tier, but the spec says this change is above it. A person should confirm the tier.
- The `test/low-stock.test.ts` expectation was updated for the new field; the plan did not list it.
- **Not checked:** the pickers' hand scanners (AC7), which are outside this repository. The pickers check the word on their devices. The products page was checked through its HTML text in tests, not by looking at it in a browser.
- **To undo:** remove the code and drop the `cold` column in a follow-up migration. Dropping it loses the marks, but no other data stores them, so nothing else needs restoring.

## Out of scope

- Changing the cold mark of a product that already exists. The mark is set once, when the product is added.
- Editing products, a "Cold" checkbox on the products page or the add-product form, temperature control, and any cold-room workflow beyond the mark.
