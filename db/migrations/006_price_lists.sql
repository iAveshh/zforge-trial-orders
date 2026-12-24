CREATE TABLE price_lists (
  id serial PRIMARY KEY,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX price_lists_name_key ON price_lists (lower(name));
CREATE TABLE price_list_prices (
  price_list_id integer NOT NULL REFERENCES price_lists (id),
  product_id integer NOT NULL REFERENCES products (id),
  price_cents integer NOT NULL CHECK (price_cents BETWEEN 0 AND 10000000),
  PRIMARY KEY (price_list_id, product_id)
);
ALTER TABLE customers ADD COLUMN price_list_id integer REFERENCES price_lists (id);
