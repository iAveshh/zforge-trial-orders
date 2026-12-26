import { readFileSync } from 'node:fs';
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

  it('is stated in the README with its cut-off', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    expect(readme).toContain('second working day after the day the order is placed');
    expect(readme).toContain('before 12:00 UTC, else on the third');
  });

  it('uses the day in UTC', () => {
    expect(deliveryDate(new Date('2026-03-02T23:59:59Z'))).toBe('2026-03-05');
    expect(deliveryDate(new Date('2026-03-03T00:00:00Z'))).toBe('2026-03-05');
  });

  it.each([
    ['Friday morning gives Tuesday', '2026-03-06T10:00:00Z', '2026-03-10'],
    ['the last second before noon', '2026-03-06T11:59:59Z', '2026-03-10'],
    ['the last millisecond before noon', '2026-03-06T11:59:59.999Z', '2026-03-10'],
    ['noon is not before noon', '2026-03-06T12:00:00Z', '2026-03-11'],
    ['Friday afternoon gives Wednesday', '2026-03-06T15:00:00Z', '2026-03-11'],
    ['Saturday morning still gets three days', '2026-03-07T10:00:00Z', '2026-03-11'],
    ['Saturday afternoon gets three days', '2026-03-07T15:00:00Z', '2026-03-11'],
    ['Sunday morning still gets three days', '2026-03-08T10:00:00Z', '2026-03-11'],
    ['Sunday afternoon gets three days', '2026-03-08T15:00:00Z', '2026-03-11'],
    ['a morning at the end of a year', '2026-12-30T10:00:00Z', '2027-01-01'],
  ])('%s', (_name, placedAt, expected) => {
    expect(deliveryDate(new Date(placedAt))).toBe(expected);
  });
});
