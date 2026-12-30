-- The phone number of a warehouse. The empty text means there is none.
ALTER TABLE warehouses ADD COLUMN phone text NOT NULL DEFAULT '';
