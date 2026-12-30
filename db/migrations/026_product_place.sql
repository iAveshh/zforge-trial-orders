-- The storage place of a product, such as A-03-2, as text. The empty text means no place; existing products have it.
ALTER TABLE products ADD COLUMN place text NOT NULL DEFAULT '';
