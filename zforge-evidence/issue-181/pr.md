# Change the note of a draft order

## Why
A typing error in an order's note could not be corrected.

## What changed
Planned: a form on the page of a draft, for admin and staff, and `POST /api/orders/:id/note`, both saving a new note while the order is a draft. Any other status answers 409 `not_draft`. The API documentation and README are updated. No database migration.

## How verified
Not built yet. Planned: API and page tests for saving, removing, refused statuses, input limits and customer access, run with `bash scripts/test.sh`, and `npm run build`.

## Risk and rollback
A new write route on orders, refused for customers. No schema change; reverting the pull request rolls it back.

## Out of scope
A history of changes, and changing any other field of an order.
