-- The e-mails to send. Saved in the same transaction as the order change; nothing sends them yet.
CREATE TABLE emails (
  id serial PRIMARY KEY,
  order_id integer NOT NULL REFERENCES orders,
  to_address text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting')),
  created_at timestamptz NOT NULL DEFAULT now()
);
