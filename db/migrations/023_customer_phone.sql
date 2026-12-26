-- The phone number of a customer. The empty text means there is none.
ALTER TABLE customers ADD COLUMN phone text NOT NULL DEFAULT '';
