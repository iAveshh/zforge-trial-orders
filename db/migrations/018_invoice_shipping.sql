-- The shipping charged on each invoice. An invoice made before this migration has it inside its net: the net less the goods.
ALTER TABLE invoices ADD COLUMN shipping_cents integer NOT NULL DEFAULT 750;
UPDATE invoices i
SET shipping_cents = i.net_cents - g.goods_cents
FROM (SELECT order_id, sum(quantity * unit_price_cents) AS goods_cents FROM order_lines GROUP BY order_id) g
WHERE g.order_id = i.order_id;
