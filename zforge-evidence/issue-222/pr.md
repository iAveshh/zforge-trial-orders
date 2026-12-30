# Keep a phone number for each warehouse

## Why

Drivers call the warehouse, and staff look its number up on a paper list. The number should be stored with the warehouse and shown by the API.

## What changed

Planned: a warehouse can be saved with an optional phone number of at most 40 characters. The API shows it for every warehouse. Warehouses that exist already show an empty phone number. The warehouse pages do not change.

## How verified

Not built yet. The plan is to test the store, the API answers, the 40-character limit and the migration default, as listed in the acceptance criteria.

## Risk and rollback

Low risk: one column with a default is added to the warehouses table. Rollback drops the column and reverts the code.

## Out of scope

The warehouse pages. Changing the phone number of a warehouse that already exists.
