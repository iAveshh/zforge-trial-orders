# Filter the order list by status

## Why

The warehouse only cares about placed orders and scrolls past the rest. The order list at `/orders` shows every order, so staff cannot narrow it to one status.

## What changed

Planned: `/orders?status=<status>` shows only orders with that status (draft, placed, shipped, cancelled). Links above the list lead to each status and to all orders. Unknown or missing values show all orders. Column sort links keep the status filter. The API is unchanged.

## How verified

Not built yet. The plan is to add route and page tests for each status, for an unknown value, for a customer's view, and for the unchanged API responses, then run the project test command.

## Risk and rollback

Read-only change to the order list page and its route. Rollback by reverting the commit; no data is written or stored.

## Out of scope

The API and the CSV export, which keep returning every order. New statuses or status transitions. Filters other than status.
