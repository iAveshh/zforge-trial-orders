# Show when an order was placed (issue-179, #179)

## Problem
The order page shows the date an order was created, but not the date it was placed. The placing time is already stored (`orders.placed_at`, read as `placedAt` on the order) and is not displayed.

## Goals
- The page of a placed or shipped order shows both the creation date and the placing date.

## Non-goals
- The order list (`/orders`) does not change.
- The CSV download, the API responses, e-mails and invoices do not change.
- No database migration or backfill, and no change to how an order is placed.

## Design
- In `orderPage` (`src/orders/pages.ts`), add a `Placed` title with its date directly after `Created` in the first details list.
- Show it only when the status is `placed` or `shipped` and `placedAt` is set. The column is nullable, so an order without a stored time gets no entry rather than an empty or made-up one.
- Format the date like Created: the existing `day` helper, `YYYY-MM-DD` of the UTC time.
- The entry is information about the order, so it appears in both the staff view and the customer view, like Created.

## Alternatives
- Show it whenever `placedAt` is set: simpler, but it would also show on an order that was placed and then cancelled, which the ticket does not ask for.
- Replace Created with Placed once an order is placed: rejected, the ticket wants both dates visible.

## Acceptance criteria
1. The page of a placed order shows the title `Placed` with the UTC date of its `placedAt` as `YYYY-MM-DD`, and still shows `Created` with the creation date.
2. The page of a shipped order shows the title `Placed` with the date it was placed, and still shows `Created`.
3. The page of a draft order has no `Placed` title.
4. The page of a cancelled order has no `Placed` title, whether it was cancelled as a draft or after being placed.
5. A customer viewing their own placed order sees the same `Placed` entry as staff.

## Risks and rollback
- Low risk: a display-only change to one page, with no data, schema, API or permission change.
- The date is the UTC day, as for Created, so near midnight it can differ from the reader's local day.
- No API or contract change, migration, feature flag or new logging. The new entry uses the same plain term and value pair as the others in the details list.
- Tests: page tests in the existing suite, run with `bash scripts/test.sh`. They set `created_at` and `placed_at` to different days and check each date under its own title, so printing the wrong date fails.
- Tests for draft and cancelled orders check that the `<dt>Placed</dt>` entry is absent, not the word "placed", which the status and warehouse texts can contain. They cover both a cancelled draft and an order cancelled after placing; only the latter has `placedAt` set.
- Rollback: revert the commit.

## Assumptions
- Cancelled orders do not show the date, including those cancelled after being placed. The ticket names only placed and shipped orders (must show) and drafts (must not). If cancelled-after-placing orders should show it, change AC4 at the spec gate.
- "Title" means the term in the order page's details list, next to `Created`.
- The customer view of the order page is included.

## Open questions
None.
