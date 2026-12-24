import { describe, expect, it } from 'vitest';
import { deliveryDate } from '../src/orders/delivery.js';

describe('delivery date', () => {
  it.each([
    ['Monday gives Thursday', '2026-03-02', '2026-03-05'],
    ['Wednesday skips the weekend', '2026-03-04', '2026-03-09'],
    ['Friday gives Wednesday', '2026-03-06', '2026-03-11'],
    ['Saturday gives Wednesday', '2026-03-07', '2026-03-11'],
    ['Sunday gives Wednesday', '2026-03-08', '2026-03-11'],
    ['the end of a year', '2026-12-30', '2027-01-04'],
    ['a leap day', '2028-02-28', '2028-03-02'],
  ])('%s', (_name, placed, expected) => {
    expect(deliveryDate(new Date(`${placed}T12:00:00Z`))).toBe(expected);
  });

  it('uses the day in UTC', () => {
    expect(deliveryDate(new Date('2026-03-02T23:59:59Z'))).toBe('2026-03-05');
    expect(deliveryDate(new Date('2026-03-03T00:00:00Z'))).toBe('2026-03-06');
  });
});
