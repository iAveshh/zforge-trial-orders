import type { OrderSummary } from './store.js';

export const STATUSES = ['draft', 'placed', 'shipped', 'cancelled'] as const;
export type Status = (typeof STATUSES)[number];

const MOVES: Record<Status, Status[]> = {
  draft: ['placed', 'cancelled'],
  placed: ['shipped', 'cancelled'],
  shipped: [],
  cancelled: [],
};

export function canMove(from: Status, to: Status): boolean {
  return MOVES[from].includes(to);
}

/** The number of orders in each status, with all four statuses present (zero when none). Pure: no I/O. */
export function countByStatus(orders: readonly Pick<OrderSummary, 'status'>[]): Record<Status, number> {
  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0])) as Record<Status, number>;
  for (const order of orders) {
    counts[order.status] += 1;
  }
  return counts;
}
