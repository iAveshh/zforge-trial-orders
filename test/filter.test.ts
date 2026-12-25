import { describe, expect, it } from 'vitest';
import { filterByStatus, parseStatusFilter } from '../src/orders/filter.js';
import type { Status } from '../src/orders/status.js';

interface Row {
  id: number;
  status: Status;
}

const rows: Row[] = [
  { id: 1, status: 'draft' },
  { id: 2, status: 'placed' },
  { id: 3, status: 'shipped' },
  { id: 4, status: 'placed' },
  { id: 5, status: 'cancelled' },
];

describe('parseStatusFilter', () => {
  it('reads each of the four statuses', () => {
    expect(parseStatusFilter(new URLSearchParams('status=placed'))).toBe('placed');
    expect(parseStatusFilter(new URLSearchParams('status=draft'))).toBe('draft');
    expect(parseStatusFilter(new URLSearchParams('status=shipped'))).toBe('shipped');
    expect(parseStatusFilter(new URLSearchParams('status=cancelled'))).toBe('cancelled');
  });

  it('gives no filter for an empty, unknown, differently cased, repeated or absent status', () => {
    expect(parseStatusFilter(new URLSearchParams(''))).toBeUndefined();
    expect(parseStatusFilter(new URLSearchParams('status='))).toBeUndefined();
    expect(parseStatusFilter(new URLSearchParams('status=unknown'))).toBeUndefined();
    expect(parseStatusFilter(new URLSearchParams('status=Placed'))).toBeUndefined();
    expect(parseStatusFilter(new URLSearchParams('status=placed&status=draft'))).toBeUndefined();
    expect(parseStatusFilter(new URLSearchParams('sort=total'))).toBeUndefined();
  });
});

describe('filterByStatus', () => {
  it('keeps only the rows with that status, in the same order', () => {
    expect(filterByStatus(rows, 'placed').map((row) => row.id)).toEqual([2, 4]);
  });

  it('returns every row when there is no status', () => {
    expect(filterByStatus(rows, undefined).map((row) => row.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it('does not change its input', () => {
    const before = rows.map((row) => row.id);
    filterByStatus(rows, 'placed');
    filterByStatus(rows, undefined);
    expect(rows.map((row) => row.id)).toEqual(before);
  });
});
