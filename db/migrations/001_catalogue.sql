CREATE TABLE products (
  id serial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  tax_rate integer NOT NULL CHECK (tax_rate BETWEEN 0 AND 10000),
  stock integer NOT NULL CHECK (stock >= 0),
  reorder_level integer NOT NULL CHECK (reorder_level >= 0),
  weight_grams integer NOT NULL CHECK (weight_grams >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customers (
  id serial PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  address_line1 text NOT NULL,
  address_line2 text NOT NULL,
  city text NOT NULL,
  postcode text NOT NULL,
  country text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
