# Show the order list in pages of 50 (issue-91)

## Why

The order list at `/orders` gets longer each week and opens slowly, because every order and line is rendered on one page.

## What changed

Not built yet. Planned: the `/orders` list shows 50 orders per page, chosen with a `page` query parameter, with Next and Previous links that keep the sort. A page that does not exist shows an empty table and a link to the first page. The customer's list is paged the same way. The JSON API and the CSV export are unchanged.

## How verified

Not built yet. The plan is to test the page parsing as a pure function, and the list route and page rendering against the database in the existing test suite, covering the acceptance criteria in the spec (page slices, sort kept across pages, links, missing pages, customer view, API and CSV unchanged).

## Risk and rollback

The database still reads all orders on each request; only the rendered rows are paged. No schema or data change. Rollback: revert the commit.

## Out of scope

The JSON API, the CSV export, the order page and paging in SQL.
