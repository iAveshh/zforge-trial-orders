-- The warehouse each order ships from. Placed orders are given Main, the warehouse that shipments
-- took from until now; drafts and orders cancelled before placing keep NULL until they are placed.

-- Refuse to run unless there is exactly one warehouse named Main, so no order is left without its warehouse.
DO $$
BEGIN
  IF (SELECT count(*) FROM warehouses WHERE lower(name) = 'main') <> 1 THEN
    RAISE EXCEPTION 'orders.warehouse_id needs exactly one warehouse named Main';
  END IF;
END $$;

ALTER TABLE orders ADD COLUMN warehouse_id integer REFERENCES warehouses(id);

UPDATE orders SET warehouse_id = (SELECT id FROM warehouses WHERE lower(name) = 'main') WHERE placed_at IS NOT NULL;
