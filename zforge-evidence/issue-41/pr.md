# Warehouses: stock for each warehouse (issue-41)

## Why
Stock is one number per product, so we cannot say how many pieces are in each warehouse. This change counts stock per warehouse.

## What changed
Planned: a `product_stock` table keyed by product and warehouse, with a migration that moves existing stock to Main and a down migration; new GET and POST endpoints under `/api/products/:id/stock`; product totals, pages and low-stock use the sum; shipment takes stock from Main. `products.stock` is kept for now and no longer read.

## How verified
Not built yet. Plan: tests for AC1 to AC11 in the spec, the migration checks and down migration, the shipment race test, and `bash scripts/test.sh`.

## Risk and rollback
The migration backfills stock and shipment is touched. Rollback is the down migration with a code revert; the old column is kept. Details are in the spec.

## Out of scope
Choosing the warehouse of an order, transfers between warehouses, stock history, and dropping `products.stock`.
