# Explain the warehouses page in one sentence

## Why

New colleagues do not know that a click on a name on the warehouses page opens the stock of that warehouse. The page now says so in one sentence.

## What changed

Planned: one static sentence, `Click a name to see the stock of a warehouse.`, between the heading and the table on `/warehouses`, plus one test that checks its position. No other page, route, data or schema changes.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh` (including the new position test) and `npm run build`, and to check that the existing overview tests on `/warehouses` still pass.

## Risk and rollback

Low risk: one static text element. Rollback is a revert of the commit that adds the sentence.

## Out of scope

Other pages, the warehouse list and its add form, and the warehouse stock page.
