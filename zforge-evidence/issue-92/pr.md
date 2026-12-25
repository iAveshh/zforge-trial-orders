# Mark overdue orders in the order list

## Why

Placed orders whose delivery date has passed look the same as on-time orders in the order list, so late orders are easy to miss.

## What changed

Planned: the order list marks a placed order whose delivery date is before today (UTC) with the word `Overdue` next to its status. Drafts, shipped and cancelled orders are never marked. No schema change; the mark is computed on render.

## How verified

Not built yet. The plan is to add tests for the mark on placed, draft, shipped, cancelled and boundary dates, then run `bash scripts/test.sh` and `npm run build`.

## Risk and rollback

Low risk: one rendering change in the order list. Rollback is reverting the commit. No data is written or migrated.

## Out of scope

E-mails about late orders, the order page, the orders CSV export, and any stored overdue flag.
