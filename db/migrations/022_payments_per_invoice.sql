-- An invoice can be paid in parts, so it may have several succeeded payments.
DROP INDEX payments_one_success;
CREATE INDEX payments_invoice ON payments (invoice_id);
