# Review of issue-143

Reviewed `git diff origin/main...HEAD` (source, migration, docs, tests) against spec.md and plan.md, by reading it.

## Acceptance criteria
All ten are met in the code and each has a test:
- 1-4: `readBarcode`, `addProduct`, the unique constraint `products_barcode_key`; tests in test/product-barcode.test.ts, including five requests at once.
- 5: the form field and the form-then-scan tests.
- 6-9: `POST /api/products/scan`; answer, not_found, invalid_input and customer tests.
- 10: docs/api.md and test/docs.test.ts.

## Correctness and quality
- A duplicate barcode raises inside the transaction, which rolls back, and is mapped to 409 `barcode_taken` outside it. A taken code still answers `code_taken`.
- Product reads of the products API go through the one column list, so they all carry `barcode`.
- `NewProduct.barcode` is optional, so the seed and other callers need no change.
- No new dependency (the requester decided on a local EAN-13 check instead of the package the ticket names). No unrelated changes, no dead code.

## Findings
No open findings. One note, not changed: in the `not_found` row of the docs error table the scan route is listed last, after a page route; the content is right.
