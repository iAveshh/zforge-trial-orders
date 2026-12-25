ALTER TABLE orders ADD COLUMN delivery_note text CHECK (char_length(delivery_note) <= 200);
