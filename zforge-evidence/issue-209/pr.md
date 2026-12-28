# Show how many products are out of stock

## Why

People count rows by hand to learn how many products have no stock left.

## What changed

Planned: the stock report gets one line above its table, such as `12 products, 3 out of stock`.

## How verified

Not built yet. The plan is to test the line's text and position, the singular form and the empty report, then run the full test suite.

## Risk and rollback

Low risk: the page only reads data. Revert the change to roll back.

## Out of scope

The products page, the overview and the API.
