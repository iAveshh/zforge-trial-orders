# Find a product by its barcode (issue-143, #143)

## Problem

Hand scanners send a product's barcode as 13 digits, but products have no barcode, so staff still type the product code.

## Goals

- A scanned barcode finds the product.
- A product can be given a barcode when it is added, through the API and the product form.

## Non-goals

- Reading barcodes with a camera.
- Editing products, including giving a barcode to a product that already exists. There is no product edit route today.
- A scan field on any page, or adding order lines by scanning.
- Barcode formats other than 13 digits (EAN-13), such as 8 or 12 digit codes.

## Design

**Decision needed (departs from acceptance criterion 3 of the ticket).** The ticket asks for the npm package `barcode-ean-reader` to check the digits. This spec proposes a small check of our own instead. Approving the spec accepts that change. Reasons:

- The package could not be looked up in this run (web access was denied). Whether it exists, what it does, its licence, maintainers and install scripts are all unverified.
- The build may only run `bash scripts/install.sh` (`npm ci`), `bash scripts/test.sh` and `npm run build`. None of them adds a package to the lockfile, so the build cannot add the dependency properly.
- The EAN-13 check is a few lines: 13 digits, where the digits weighted 1, 3, 1, 3 and so on, including the last one, sum to a multiple of 10.

**Storage.** A new migration `db/migrations/021_product_barcode.sql` adds `barcode text` to `products`, nullable, with a unique constraint. Text keeps leading zeros. Existing products get no barcode.

**Input.** One check function, used both when adding a product and when scanning. Surrounding spaces are trimmed, as for other text fields. When adding, a missing, `null` or blank barcode is stored as `NULL`. Any other value must be text holding a valid EAN-13, otherwise the answer is 400 `invalid_input`.

**Adding.** `POST /api/products` and the form on `/products` (a new optional "Barcode" field) take the barcode. A barcode another product has gives 409 with the new code `barcode_taken`, and nothing is added. The unique constraint decides this, so two requests at once cannot both succeed. A taken product code still gives `code_taken`.

**Finding.** `POST /api/products/scan` takes `{ "barcode": "..." }` and answers 200 with the product in the same shape as the other product answers. A valid barcode that no product has gives 404 `not_found`. A missing, blank or wrong barcode gives 400 `invalid_input`. Like the other product routes, it is for signed-in accounts that are not customers: a customer gets 403 `not_allowed`.

**Answers and docs.** Every product answer of the API gains `barcode` (text or `null`). `docs/api.md` describes the field, the scan route and the new error code. The products table on `/products` is unchanged.

## Alternatives

- **The package `barcode-ean-reader`, as the ticket asks.** Possible if the requester confirms the exact package and version and a person adds it to `package.json` and the lockfile on this branch. The spec would then be revised.
- **A database check of the check digit.** Not proposed: one check in the application is enough, as the application is what writes products.
- **`GET` with the barcode in the query.** Not proposed: the ticket names a `POST` route.

## Acceptance criteria

1. `POST /api/products` with a valid 13 digit barcode answers 201 and the product includes that `barcode`.
2. Adding a product with no barcode, a `null` one or a blank one succeeds and gives `barcode: null`; several products can be added this way.
3. Adding a product with a barcode that is not a valid EAN-13 (wrong check digit, not 13 digits, a non-digit, or a JSON number) answers 400 `invalid_input` and adds nothing.
4. Adding a product with a barcode another product has answers 409 `barcode_taken` and adds nothing, also when two such requests run at once.
5. The product form has an optional barcode field, and a product added through it with a barcode can then be found by scanning it.
6. `POST /api/products/scan` with the barcode of a product, for example `4006381333931`, answers 200 with that product.
7. `POST /api/products/scan` with a valid barcode no product has answers 404 `not_found`.
8. `POST /api/products/scan` with a missing, blank or wrong barcode answers 400 `invalid_input`.
9. A customer account calling `POST /api/products/scan` gets 403 `not_allowed`.
10. `docs/api.md` describes the barcode field, the scan route and `barcode_taken`.

## Risks and rollback

- The migration only adds an empty nullable column, so existing data is not changed. Adding the unique constraint locks `products` briefly.
- Existing products have no barcode and this change gives no way to add one, so scanning finds only products added afterwards.
- Rollback: revert the code. The column can stay, unused. An applied migration file must not be removed or edited, because the migration runner refuses to start then; keep `021_product_barcode.sql` when reverting, and drop the column with a later migration if wanted.
- Medium tier fits: a new column, one new signed-in route and no new dependency under this proposal. Adding the package would add third-party code and should be reviewed as such.

## Assumptions

- The product package check is replaced by our own EAN-13 check (see Design).
- "13 digits" means EAN-13, including its check digit.
- Setting a barcode only when a product is added is enough for this change.

## Open questions

- Do you accept our own EAN-13 check instead of `barcode-ean-reader`? If not, please give the package's link and version; a person also needs to add it to the lockfile.
- Existing products cannot get a barcode with this change. Should a way to set it be a separate ticket, or part of this one?
