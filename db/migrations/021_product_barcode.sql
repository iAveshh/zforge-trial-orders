-- The EAN-13 barcode of a product, as text so that leading zeros stay. Existing products have none.
ALTER TABLE products ADD COLUMN barcode text CONSTRAINT products_barcode_key UNIQUE;
