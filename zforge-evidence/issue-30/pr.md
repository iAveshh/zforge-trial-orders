# Returns: credit note (issue-30)

## Why

The customer needs a printable paper for the goods that came back. A return is recorded and refunded, but no document shows what was returned and what is paid back. The credit note is made by the invoice service, as the invoices are. The ticket also renames the return's `state` to `condition`, so it is not mixed up with the status of the order.

## What changed

Planned, not built yet:

- Migration `013_return_condition.sql` renames `returns.state` to `condition`; existing values are kept.
- The API of returns takes and returns `condition` only; the error text reads "Condition must be unopened or damaged".
- New route `GET /returns/:id/print` builds the credit note through the invoice service with the title "Credit note", without a Shipping row and without a number.
- Each line sent to the invoice service carries the pieces returned before, so the tax of a line is computed on the cumulative pieces, as the refund rule does.
- The invoice service accepts the optional `title`, `show_shipping` and `before`; the invoice page is unchanged.
- `docs/api.md` describes the rename and the new route.

## How verified

Not built yet. The plan is to test the print route (page content, title, total, no Shipping row, refusal of a different total, unknown id, service down), the rounding (two returns of one line print 7.72 and 7.71; a line named twice prints), the rename (old `state` body refused, migration keeps values), and the invoice service (`before` default 0, invoice page unchanged). zforge-verify records the results.

## Risk and rollback

Breaking API change for clients that use `state` on returns; no alias is kept. Deploy the invoice service before the app, so the second return is not refused. Rollback: revert the commit and run the reverse migration (`condition` back to `state`); no data is lost.

## Out of scope

- Numbers for credit notes.
- E-mail of the credit note and a credit note button on the order page.
- Any change to the refund rule, stock, return rules or the order status.
