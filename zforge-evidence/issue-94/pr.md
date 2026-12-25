# Search the order list by customer (issue-94)

## Why
Staff look for a customer's order by eye in the full order list. A text search by customer name on the list
removes that step.

## What changed
Planned: `GET /orders` takes an optional `customer` value and shows only the orders of customers whose name contains
it, ignoring letter case. A search field above the list does the same and keeps its text. Sort links keep the
search. The customer restriction still applies first, so customers see only their own orders. The API and CSV
export do not change.

## How verified
Not built yet. The plan is to run `bash scripts/test.sh` and check the acceptance criteria AC1 to AC9 in the
store and route tests, including a customer account searching for another customer's name.

## Risk and rollback
Customer data exposure is the main risk: the search runs after the customer restriction and is tested for it (AC7).
No database change or migration. Rollback is a plain revert of the commit.

## Out of scope
Searching by order number, searching by other fields, and any change to `/api/orders` or the CSV export.
