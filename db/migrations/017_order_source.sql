ALTER TABLE orders ADD COLUMN source text NOT NULL DEFAULT 'phone' CHECK (source IN ('phone', 'email', 'web'));
