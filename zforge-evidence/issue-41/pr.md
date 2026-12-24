# Warehouses: stock for each warehouse (issue-41)

## Why
Stock is one number per product, so we cannot say how many pieces are in each warehouse. This change counts stock per warehouse.

## What changed
Planned: a `product_stock` table keyed by product and warehouse, added by migration `009_product_stock.sql`, which moves existing stock to Main; new GET and POST endpoints under `/api/products/:id/stock`, where POST creates the row when there is none; product totals, the `/products` page and low-stock use the sum; shipment takes stock from Main. `products.stock` is kept (with a default of 0) and no longer read or written. Returns (#28) is not waited for: if its stock update is on main when this is built, it is moved to `product_stock`. The deploy stops the old application before the new one starts. The rollback is SQL in the spec, not a down migration file.

## How verified
Not built yet. Plan: tests for AC1 to AC11 in the spec, the migration checks and the rollback SQL, the shipment race test, and `bash scripts/test.sh`.

## Risk and rollback
The migration backfills stock and shipment is touched. Rollback is the SQL in the spec's "Risks and rollback", run with the old code stopped and a code revert; the old column is kept. Details are in the spec.

## Out of scope
Choosing the warehouse of an order, transfers between warehouses, stock history, a product detail endpoint or page, and dropping `products.stock`.
