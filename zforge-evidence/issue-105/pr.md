# Only admins cancel a placed order (issue-105, #105)

## Why

A placed order was cancelled by mistake and the customer waited for it. Staff may cancel only drafts; admins keep cancelling drafts and placed orders.

## What changed

Planned: the cancel action refuses staff for a placed order with 403 `not_allowed`; the order page hides the "Cancel order" button for staff on a placed order; docs updated. Nothing is built yet.

## How verified

Not built yet. Planned: tests for the acceptance criteria in the spec (staff refused on placed orders via API and form, staff can still cancel drafts, admin unchanged, customer unchanged), then `bash scripts/test.sh` and `npm run build`.

## Risk and rollback

Touches the cancel path and the order page. No schema change. Rollback: revert the commit.

## Out of scope

Asking for a reason when cancelling; changing place, ship, invoice or return rights; changing customer access.
