-- The shipping charged on each invoice. Invoices made before this migration were charged 7.50.
ALTER TABLE invoices ADD COLUMN shipping_cents integer NOT NULL DEFAULT 750;
