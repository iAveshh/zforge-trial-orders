-- Stock per warehouse. The existing stock of each product becomes its count in Main.
-- products.stock is kept (an expand step): no code reads or writes it after this migration.

-- Refuse to run unless there is exactly one warehouse named Main, so no stock can go missing.
DO $$
BEGIN
  IF (SELECT count(*) FROM warehouses WHERE lower(name) = 'main') <> 1 THEN
    RAISE EXCEPTION 'product_stock needs exactly one warehouse named Main';
  END IF;
END $$;

CREATE TABLE product_stock (
  product_id integer NOT NULL REFERENCES products(id),
  warehouse_id integer NOT NULL REFERENCES warehouses(id),
  quantity integer NOT NULL CHECK (quantity >= 0),
  PRIMARY KEY (product_id, warehouse_id)
);

INSERT INTO product_stock (product_id, warehouse_id, quantity)
SELECT p.id, w.id, p.stock FROM products p CROSS JOIN warehouses w WHERE lower(w.name) = 'main';

-- The totals must agree, and no stock may sit in another warehouse, or the migration fails.
DO $$
BEGIN
  IF (SELECT coalesce(sum(stock), 0) FROM products) <> (SELECT coalesce(sum(quantity), 0) FROM product_stock) THEN
    RAISE EXCEPTION 'product_stock totals do not match products.stock';
  END IF;
  IF (SELECT count(*) FROM product_stock ps JOIN warehouses w ON w.id = ps.warehouse_id WHERE lower(w.name) <> 'main') <> 0 THEN
    RAISE EXCEPTION 'product_stock has stock outside Main';
  END IF;
END $$;

ALTER TABLE products ALTER COLUMN stock SET DEFAULT 0;
