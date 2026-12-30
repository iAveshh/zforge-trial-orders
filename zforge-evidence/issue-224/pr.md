# Read one warehouse over the API (issue-224)

## Why

The driver app loads the whole warehouse list just to show one warehouse. A route for one warehouse by its id removes that wasted load.

## What changed

Planned: one new read-only route, `GET /api/warehouses/:id`. It returns the warehouse's id, name and city. Admin and staff accounts may read it, as they may read the list. Customer accounts get 403, and an unknown id gets 404 `not_found`. The route is documented in the API document.

## How verified

Not built yet. Planned tests: a known id read by an admin or staff account, an unknown id, a non-numeric id, a customer account, and a signed-out request. The existing access tests also check the signed-out case for every route.

## Risk and rollback

Low risk: one read-only route and one documentation entry. No data changes and no migration. To roll back, remove the route and its documentation entry.

## Out of scope

The warehouse pages, creating, listing and transferring warehouses, and any change to roles.
