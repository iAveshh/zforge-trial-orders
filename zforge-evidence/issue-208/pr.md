# Say so when a product search finds nothing

## Why
An empty table after a search looks like a broken page.

## What changed
Planned: a search with no result shows a message with the searched text, in place of the empty table.

## How verified
Not built yet. The plan is to add page tests for the message, the missing table and the unchanged cases, then run the test script and the build.

## Risk and rollback
Low risk: only the display of the products page changes. Revert the pull request to roll back.

## Out of scope
The products API and the other pages.
