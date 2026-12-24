-- The condition of goods that came back, so that it is not mixed up with the status of the order.
-- Only the name changes; the values and the CHECK constraint follow the column.
ALTER TABLE returns RENAME COLUMN state TO condition;
