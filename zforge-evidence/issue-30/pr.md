# Returns: credit note

## Why

The customer needs a printable paper for the goods that came back. The rename of the return's `state` to `condition` removes a mix-up with the order status.

## What changed

Planned, not built yet:

- Migration 012 renames `returns.state` to `condition`.
- The return API takes and returns `condition` only.
- New `GET /returns/:id/print` page, made by the invoice service with the title "Credit note", refused with `totals_differ` when its total differs from the refund.
- Docs and tests follow the rename and the new page.

## How verified

Not built yet. The plan is to test the rename, the print route (page content, title, total, mismatch refused, unknown id, service down) and the unchanged invoice page with the test command, then check each acceptance criterion in zforge-verify.

## Risk and rollback

Breaking API change for `state` (no alias). Rounding of split returns may refuse a credit note with `totals_differ`. Rollback: revert the commit and run the reverse migration.

## Out of scope

Numbers for credit notes, shipping on the credit note, e-mailing it, and any change to the refund, stock or order status.
