-- Agreed prices on order lines: a line priced from the customer's price list is marked, and keeps the normal price
-- of its product at the time it was added. Lines written before this migration get false and NULL.
ALTER TABLE order_lines
  ADD COLUMN agreed_price boolean NOT NULL DEFAULT false,
  ADD COLUMN normal_price_cents integer,
  ADD CONSTRAINT order_lines_agreed_has_normal CHECK (NOT agreed_price OR normal_price_cents IS NOT NULL);
