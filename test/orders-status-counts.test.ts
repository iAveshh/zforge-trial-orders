import { describe, expect, it } from 'vitest';
import { countByStatus, STATUSES, type Status } from '../src/orders/status.js';

function withStatuses(statuses: Status[]): { status: Status }[] {
  return statuses.map((status) => ({ status }));
}

describe('countByStatus', () => {
  it('counts the orders of each status', () => {
    const counts = countByStatus(withStatuses(['draft', 'draft', 'placed', 'cancelled']));
    expect(counts).toEqual({ draft: 2, placed: 1, shipped: 0, cancelled: 1 });
  });

  it('gives all four statuses zero for an empty list', () => {
    expect(countByStatus([])).toEqual({ draft: 0, placed: 0, shipped: 0, cancelled: 0 });
  });

  it('has exactly the keys of STATUSES, and its values sum to the number of orders', () => {
    const orders = withStatuses(['shipped', 'shipped', 'shipped', 'draft']);
    const counts = countByStatus(orders);
    expect(Object.keys(counts).sort()).toEqual([...STATUSES].sort());
    expect(Object.values(counts).reduce((sum, count) => sum + count, 0)).toBe(orders.length);
  });
});
