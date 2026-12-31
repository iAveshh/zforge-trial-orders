# Correct the city and phone of a warehouse over the API (issue-239)

## Why

A warehouse moved, and its city could only be corrected in the database. An admin can now correct the city and phone through the API.

## What changed

Planned: a new call that changes the city and phone of one warehouse and answers with the warehouse, as the read call does. Only an admin may use it. The name cannot be changed. A refused request changes nothing.

## How verified

Not built yet. The plan is to run the test suite, including new tests for each acceptance criterion, and to check the API documentation.

## Risk and rollback

Any admin can change the city and phone of a warehouse. The origin check, which refused cross-site writes before, now covers this call too. No database migration is added, so a plain revert of the commit is a safe rollback: it removes the new call and its tests, and the stored cities and phones stay as they are.

## Out of scope

The warehouse pages in the web interface. Changing a warehouse name. Creating or deleting warehouses.
