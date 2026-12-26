# Get one order by its id (issue-132, #132)

## Why

A tool that needs one order has to load the whole list, and the list has no lines.

## What changed

Planned: a new call, `GET /api/orders/:id`, that returns one order with its lines, shipment and invoice id, in the same shape as the other order calls. A customer account may read its own orders only. The API document describes the call.

## How verified

Not built yet. Plan: API tests for each acceptance criterion, including another customer's order and a call without a session, then the full test script and the build.

## Risk and rollback

The call adds a route that customer accounts may use, so the ownership check matters. No data change. Rollback is reverting the pull request.

## Out of scope

Changing an order, and any change to the list answers, the CSV or the web pages.
