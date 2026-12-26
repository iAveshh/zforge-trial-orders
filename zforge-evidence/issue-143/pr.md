# Find a product by its barcode

## Why

Hand scanners send a product's barcode, but products have none, so staff type the product code.

## What changed

- A product can have an optional, unique barcode, set when it is added through the API or the product form. Every product answer of the API now includes it.
- A new scan route returns the product for a barcode, answers not found for a valid barcode no product has, and refuses a missing or wrong one. Customer accounts may not call it.
- A taken barcode is refused with the new error code barcode_taken.
- A migration adds the column. The API document describes the field, the route and the error code.
- The barcode check is our own EAN-13 check instead of the package barcode-ean-reader that the ticket names, as the requester decided. The requester states that the package is not on the public npm registry. No dependency is added.

## How verified

The project tests and the build passed. The diff was reviewed by reading it, including a security review.

- AC1: test/product-barcode.test.ts "answers and lists the barcode, trimmed, with its leading zeros" - passed
- AC2: test/product-barcode.test.ts "adds several products with no, a null or a blank barcode" - passed
- AC3: test/product-barcode.test.ts "refuses the barcode %j and adds nothing" - passed
- AC4: test/product-barcode.test.ts "refuses a barcode that is taken and adds nothing" and "lets only one of several requests at once have a barcode" - passed
- AC5: test/product-barcode.test.ts "has an optional barcode field", "adds a product with a barcode, and one with the field left blank" and "finds a product that was added through the form" - passed
- AC6: test/product-barcode.test.ts "answers the product with the barcode, in the shape of the other product answers" - passed
- AC7: test/product-barcode.test.ts "answers not_found for a valid barcode no product has" - passed
- AC8: test/product-barcode.test.ts, scan route "refuses %j" - passed
- AC9: test/product-barcode.test.ts "is refused for a customer account" - passed
- AC10: test/docs.test.ts "describes the field, the scan route and the new error code" - passed

Not verified: no check with a real hand scanner and no manual check in a browser. The error page shown when the form sends a taken barcode has no test of its own.

## Risk and rollback

The migration adds an empty nullable column with a unique constraint and leaves existing data unchanged; adding the constraint locks the products table briefly. To roll back, revert the code and keep the migration file 021_product_barcode.sql, because the migration runner refuses to start when an applied file is missing.

## Out of scope

Camera reading, a scan field on pages, barcode formats other than 13 digits, and setting a barcode on an existing product (a separate ticket, as the requester decided). Until that is done, scanning finds only products added with a barcode.
