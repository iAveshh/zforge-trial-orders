CREATE TABLE orders (
  id serial PRIMARY KEY,
  customer_id integer NOT NULL REFERENCES customers,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'placed', 'shipped', 'cancelled')),
  delivery_date date,
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  placed_at timestamptz
);

CREATE TABLE order_lines (
  id serial PRIMARY KEY,
  order_id integer NOT NULL REFERENCES orders,
  product_id integer NOT NULL REFERENCES products,
  quantity integer NOT NULL,
  unit_price_cents integer NOT NULL,
  tax_rate integer NOT NULL
);

CREATE INDEX order_lines_order_id ON order_lines (order_id);

CREATE TABLE shipments (
  id serial PRIMARY KEY,
  order_id integer NOT NULL UNIQUE REFERENCES orders,
  carrier text NOT NULL,
  tracking_code text NOT NULL,
  shipped_at timestamptz NOT NULL DEFAULT now()
);
