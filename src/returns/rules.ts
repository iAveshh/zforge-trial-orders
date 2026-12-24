// The rules for a return. Pure: no database and no clock; the caller passes the time of the request.

const WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export interface Violation {
  rule: string;
  message: string;
}

export interface ReturnCheck {
  order: { id: number; status: string };
  /** When the order shipped, or null when there is no shipment. */
  shippedAt: Date | null;
  requestedAt: Date;
  /** The lines the customer asks to return. */
  lines: { orderLineId: number; quantity: number }[];
  /** The order lines named in the request, with the pieces already returned. */
  orderLines: { id: number; orderId: number; quantity: number; returnedQuantity: number }[];
}

export function returnViolations(check: ReturnCheck): Violation[] {
  const violations: Violation[] = [];
  const { order, shippedAt, requestedAt, lines, orderLines } = check;

  if (order.status !== 'shipped') {
    violations.push({ rule: 'status', message: 'Only a shipped order can be returned.' });
  }

  if (shippedAt === null) {
    violations.push({ rule: 'window', message: 'The order has no shipment.' });
  } else if (Number.isNaN(requestedAt.getTime()) || Number.isNaN(shippedAt.getTime())) {
    // NaN makes every comparison false, so an invalid date would pass the window silently.
    violations.push({ rule: 'window', message: 'The return time or the shipping time is not a valid date.' });
  } else if (requestedAt.getTime() < shippedAt.getTime()) {
    violations.push({ rule: 'window', message: 'The return is requested before the order shipped.' });
  } else if (requestedAt.getTime() - shippedAt.getTime() > WINDOW_MS) {
    violations.push({ rule: 'window', message: 'The return is requested more than 30 days after shipping.' });
  }

  if (lines.length === 0) {
    violations.push({ rule: 'lines', message: 'A return must list at least one order line.' });
  }

  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      violations.push({ rule: 'quantity', message: 'A returned quantity must be a whole number above zero.' });
    }
  }

  // Requested pieces per order line; the same line named twice counts once, added together.
  const requested = new Map<number, number>();
  for (const line of lines) {
    requested.set(line.orderLineId, (requested.get(line.orderLineId) ?? 0) + line.quantity);
  }

  for (const [orderLineId, quantity] of requested) {
    const orderLine = orderLines.find((candidate) => candidate.id === orderLineId);
    if (!orderLine || orderLine.orderId !== order.id) {
      violations.push({ rule: 'line', message: `Order line ${orderLineId} is not a line of this order.` });
      continue;
    }
    if (orderLine.returnedQuantity + quantity > orderLine.quantity) {
      violations.push({
        rule: 'pieces',
        message: `Order line ${orderLineId}: more pieces than were shipped and not yet returned.`,
      });
    }
  }

  return violations;
}
