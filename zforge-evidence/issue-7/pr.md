# Add a page for each customer with their orders

## Why

To see what a customer ordered, staff search the order list by eye. Each customer should have a page of their own with their details and orders.

## What changed

Planned: a `/customers/:id` page showing the customer's name, email, address and orders (newest first, each linked to its order), a sentence when the customer has no orders, and "Not found" for an unknown id. Customer names on the customers list link to that page. No schema change.

## How verified

Not built yet. Plan: tests for the customer page (orders of one customer only, ordering, empty state, unknown and non-numeric ids, escaping), the link on the customers list, and the existing suite via `bash scripts/test.sh`, plus `npm run build`. Front-end: a keyboard check of the new link and the order links, and a before/after screenshot of the customers list and the new page once built; if a screenshot is not taken, the reason is recorded in the verify step.

## Risk and rollback

Read-only page; no data written and no schema change. Rollback: revert the commit.

## Out of scope

Changing a customer, a JSON API for one customer, changes to the orders list, order pages, invoices or products.
