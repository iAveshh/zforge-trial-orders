import { describe, expect, it } from 'vitest';
import type { ListedOrder } from '../src/orders/sort.js';
import { parseSort, sortOrders } from '../src/orders/sort.js';

function order(id: number, customerName: string, createdAt: string, totalCents: number): ListedOrder {
  return {
    id,
    customerId: id,
    customerName,
    status: 'draft',
    deliveryDate: null,
    note: '',
    discountCode: null,
    createdAt: new Date(createdAt),
    placedAt: null,
    source: 'phone',
    warehouseId: null,
    warehouseName: null,
    totals: { netCents: totalCents, taxCents: 0, totalCents },
    lineCount: 0,
    invoiceState: 'none',
  };
}

describe('parseSort', () => {
  it('reads the three keys', () => {
    expect(parseSort(new URLSearchParams('sort=customer'))).toBe('customer');
    expect(parseSort(new URLSearchParams('sort=total'))).toBe('total');
    expect(parseSort(new URLSearchParams('sort=date'))).toBe('date');
  });

  it('falls back to date when the sort is missing, empty, unknown or repeated', () => {
    expect(parseSort(new URLSearchParams(''))).toBe('date');
    expect(parseSort(new URLSearchParams('sort='))).toBe('date');
    expect(parseSort(new URLSearchParams('sort=unknown'))).toBe('date');
    expect(parseSort(new URLSearchParams('sort=total&sort=customer'))).toBe('date');
  });
});

describe('sortOrders', () => {
  const orders = [
    order(1, 'b', '2026-12-01T10:00:00Z', 500),
    order(2, 'A', '2026-12-02T10:00:00Z', 900),
    order(3, 'a2', '2026-12-03T10:00:00Z', 100),
    order(4, 'C', '2026-12-04T10:00:00Z', 900),
  ];
  const ids = (list: ListedOrder[]) => list.map((item) => item.id);

  it('sorts by customer name, ignoring case, with newest first on ties', () => {
    expect(sortOrders(orders, 'customer').map((item) => item.customerName)).toEqual(['A', 'a2', 'b', 'C']);
    const sameName = [order(1, 'Same', '2026-12-01T10:00:00Z', 1), order(2, 'same', '2026-12-05T10:00:00Z', 1)];
    expect(ids(sortOrders(sameName, 'customer'))).toEqual([2, 1]);
  });

  it('sorts by total, highest first, with newest first on ties', () => {
    expect(ids(sortOrders(orders, 'total'))).toEqual([4, 2, 1, 3]);
  });

  it('sorts by date, newest first, with the higher id first on the same time', () => {
    expect(ids(sortOrders(orders, 'date'))).toEqual([4, 3, 2, 1]);
    const sameTime = [order(5, 'x', '2026-12-01T10:00:00Z', 1), order(6, 'y', '2026-12-01T10:00:00Z', 1)];
    expect(ids(sortOrders(sameTime, 'date'))).toEqual([6, 5]);
  });

  it('does not change its input', () => {
    const before = ids(orders);
    sortOrders(orders, 'total');
    expect(ids(orders)).toEqual(before);
  });
});
