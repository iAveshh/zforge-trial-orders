-- The internal note on a customer. The empty text means there is no note.
ALTER TABLE customers ADD COLUMN note text NOT NULL DEFAULT '';
