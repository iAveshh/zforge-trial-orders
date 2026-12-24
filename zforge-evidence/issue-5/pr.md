# Mark products that are low in stock

## Why

Each product has a reorder level, but nobody notices when its stock falls to or below it. The products page and the overview should show what has to be ordered.

## What changed

Planned: a shared rule (reorder level above 0 and stock at or below it) marks the products whose row shows `Low stock`, and the overview gets a `Low stock` count computed with the same rule in SQL. No schema change and no change to the JSON API.

## How verified

Not built yet. The plan is to run the automated tests (`bash scripts/test.sh`) and the build (`npm run build`), covering the acceptance criteria in the spec. For the page change, the plan is a keyboard and screen-reader check of the marker in the products table, and a before/after screenshot of the products page and overview, or a note on why none is taken.

## Risk and rollback

Low risk: the change reads existing columns and adds text to the products page and the overview. Rollback is a revert of the commit; no data is changed.

## Out of scope

E-mails and automatic orders to suppliers, changes to how stock or reorder levels are stored, and changes to the JSON response of `GET /api/products`.
