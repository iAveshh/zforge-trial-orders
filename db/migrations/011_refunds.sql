-- The refund of a return: when it was paid back, how much, and the provider's reference. Existing returns stay NULL.
ALTER TABLE returns
  ADD COLUMN refunded_at timestamptz NULL,
  ADD COLUMN refund_cents integer NULL,
  ADD COLUMN refund_reference text NULL;
