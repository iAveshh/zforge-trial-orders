# Show the last order next to each customer

## Why

Sales wants to call customers who have not ordered for a while, and the customers page says nothing about orders. About 10,000 customers from the old system arrive next month, too many to open one by one.

## What changed

Planned: the customers page gets a column `Last order` with the date of each customer's most recently created order, linked to that order, or `none` for a customer without orders. Orders of every status count. The last orders are read with one query for the whole page. No schema, API or configuration change.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh` and `npm run build`, with tests for the newest of several orders, a customer without orders, no mix-up between customers, draft and cancelled orders, a query count that does not grow with the number of customers, and a customer account still being refused.

## Risk and rollback

The page already lists every customer on one page and will be long with about 10,000 of them. Imported customers without their order history will show `none` even if they ordered in the old system. Rollback is a revert of the change; no data is touched.

## Out of scope

Sorting or filtering by the last order, paging or searching the customers page, and importing the old address book or order history.
