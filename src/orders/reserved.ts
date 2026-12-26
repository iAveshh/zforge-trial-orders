/**
 * The lines that hold stock: those of placed orders. Reserved pieces are the sum of their quantities,
 * computed from the orders and never stored. Use as `FROM ${PLACED_LINES}`; `o` is the order, `l` the line.
 */
export const PLACED_LINES = `order_lines l JOIN orders o ON o.id = l.order_id AND o.status = 'placed'`;
