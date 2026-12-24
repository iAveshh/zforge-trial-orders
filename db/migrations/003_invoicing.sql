-- The last invoice number of each year. A rolled back invoice gives its number back.
CREATE TABLE invoice_counters (
  year integer PRIMARY KEY,
  last_number integer NOT NULL
);

CREATE TABLE invoices (
  id serial PRIMARY KEY,
  number text NOT NULL UNIQUE,
  order_id integer NOT NULL UNIQUE REFERENCES orders,
  net_cents bigint NOT NULL,
  tax_cents bigint NOT NULL,
  total_cents bigint NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid')),
  issued_at timestamptz NOT NULL
);

CREATE TABLE payments (
  id serial PRIMARY KEY,
  invoice_id integer NOT NULL REFERENCES invoices,
  amount_cents bigint NOT NULL,
  status text NOT NULL CHECK (status IN ('succeeded', 'declined', 'error')),
  provider_reference text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX payments_one_success ON payments (invoice_id) WHERE status = 'succeeded';
