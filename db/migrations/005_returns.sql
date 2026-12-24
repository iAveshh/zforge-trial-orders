CREATE TABLE returns (
  id serial PRIMARY KEY,
  order_id integer NOT NULL REFERENCES orders,
  state text NOT NULL CHECK (state IN ('unopened', 'damaged')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE return_lines (
  id serial PRIMARY KEY,
  return_id integer NOT NULL REFERENCES returns,
  order_line_id integer NOT NULL REFERENCES order_lines,
  quantity integer NOT NULL CHECK (quantity > 0)
);

CREATE INDEX return_lines_order_line_id ON return_lines (order_line_id);
