-- The warehouses. A name is unique in any letter case; the first warehouse is Main, in Millbrook.
CREATE TABLE warehouses (
  id serial PRIMARY KEY,
  name text NOT NULL,
  city text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (name ~ '\S' AND city ~ '\S')
);

CREATE UNIQUE INDEX warehouses_name_lower_key ON warehouses (lower(name));

INSERT INTO warehouses (name, city) VALUES ('Main', 'Millbrook');
