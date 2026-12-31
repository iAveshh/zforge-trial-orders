-- The opening hours of a warehouse. The empty text means none are given.
ALTER TABLE warehouses ADD COLUMN hours text NOT NULL DEFAULT '';
