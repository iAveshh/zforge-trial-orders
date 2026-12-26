# Warn about unusually large orders

## Why
A wrongly typed quantity (5,000 boxes in place of 50) can be placed without anyone noticing.

## What changed
Planned: the page of a draft shows a warning for each product whose quantity is more than 5 times what the customer usually orders (the median of their placed and shipped orders). Placing is not blocked. No database or API change.

## How verified
Not built yet. Planned: tests written first for the rule and for the draft page (threshold, summed lines, fallback over all products, no history, statuses and customers that do not count, placing still works), then the full test script and build.

## Risk and rollback
The threshold is a judgement, so some mistakes may be missed and some real large orders warned about; placing is never affected. A new customer gets no warning. Roll back by reverting the change.

## Out of scope
Blocking or confirming orders, the order list, the JSON API, a configurable threshold.
