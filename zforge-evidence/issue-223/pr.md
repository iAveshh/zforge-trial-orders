# Keep the storage place of a product (issue-223, #223)

## Why

Pickers do not know on which shelf a product lies. The product list should follow the order of the walk through the store.

## What changed

Planned: a product gets an optional storage place when it is added, such as `A-03-2`. The product answers show it, and the product list is ordered by place, then by code. Products without a place are listed last. The products page shows the place as a read-only column.

## How verified

Not built yet. The plan is to test each acceptance criterion through the API and the page, through `bash scripts/test.sh`.

## Risk and rollback

A new column on the products table, added by an additive migration. Rollback drops the column and reverts the code. Only the place is lost.

## Out of scope

- An input field for the place on the products page.
- Changing the place of a product that already exists.
- Checking that a place exists in a warehouse.
