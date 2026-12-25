ALTER TABLE accounts ADD COLUMN role text NOT NULL DEFAULT 'admin';
ALTER TABLE accounts ALTER COLUMN role DROP DEFAULT;
ALTER TABLE accounts ADD CONSTRAINT accounts_role_check CHECK (role IN ('admin', 'staff', 'customer'));
ALTER TABLE accounts ADD COLUMN customer_id integer NULL REFERENCES customers(id);
ALTER TABLE accounts ADD CONSTRAINT accounts_customer_check CHECK ((role = 'customer' AND customer_id IS NOT NULL) OR (role <> 'customer' AND customer_id IS NULL));
