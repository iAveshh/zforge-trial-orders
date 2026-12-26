# Find a product by its barcode (issue-143)

## Why

Hand scanners send a product's barcode, but products have none, so staff type the product code.

## What changed

Planned, not built yet:

- An optional, unique barcode on products, taken by the API and the product form.
- A scan route that returns the product for a barcode.
- Our own EAN-13 check instead of the package the ticket names, as the requester decided. The requester states that the package is not on the public npm registry.

## How verified

Not built yet. The plan is to run tests for the barcode check, adding, duplicates (including two at once), scanning, customer access and the migration, plus the build.

## Risk and rollback

The migration adds an empty column. To roll back, revert the code and keep the migration file.

## Out of scope

Camera reading, setting a barcode on existing products (a separate ticket, as the requester decided), scanning on pages, and barcode formats other than 13 digits.
