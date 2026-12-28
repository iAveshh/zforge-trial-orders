# Show the number of customers on the customers page

## Why
The customers page does not say how many customers there are, so people count by hand.

## What changed
Planned: the customers page will show the number of customers above its table, for example "12 customers". With one customer it will say "1 customer". The README will mention it.

## How verified
Not built yet. The plan is to add tests for no customers, one, several and the sort by city, then run the full test suite.

## Risk and rollback
Low risk: one line of text on one page. No data changes. Revert the change to roll back.

## Out of scope
The overview page and the API.
