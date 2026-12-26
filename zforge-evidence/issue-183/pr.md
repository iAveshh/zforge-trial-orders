# Warn about unusually large orders

## Why
A wrongly typed quantity (5,000 boxes in place of 50) can be placed without anyone noticing.

## What changed
Planned: the page of a draft shows a warning for each product whose quantity is more than 10 times the largest quantity the customer ordered before (on placed and shipped orders, over all products). Placing is not blocked. No database or API change. A second proposed rule, a fixed limit of 1,000 pieces, waits for a decision.

## How verified
Not built yet. Planned: tests written first for the rule and for the draft page (threshold, summed lines, products never ordered, no history, statuses and customers that do not count, placing still works), then the full test script and build.

## Risk and rollback
A placed mistake raises the limit and can hide a repeat; a new customer gets no warning. Placing is never affected. Roll back by reverting the change.

## Out of scope
Blocking or confirming orders, the order list, the JSON API, a configurable threshold.
