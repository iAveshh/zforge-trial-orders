import { describe, expect, it } from 'vitest';
import { formatCents, formatListPrice, parseHundredths, shortCode } from '../src/shared/text.js';

describe('text helpers', () => {
  it('writes cents as an amount', () => {
    expect([0, 5, 750, 123456, -205].map(formatCents)).toEqual(['0.00', '0.05', '7.50', '1234.56', '-2.05']);
  });

  it('writes a list price of 100.00 and more in whole units, rounded half up', () => {
    expect([10000, 10049, 10050, 123449, 123450].map(formatListPrice)).toEqual(['100', '100', '101', '1234', '1235']);
  });

  it('keeps the cents of a list price below 100.00', () => {
    expect([0, 29, 9950, 9999].map(formatListPrice)).toEqual(['0.00', '0.29', '99.50', '99.99']);
  });

  it('reads an amount without rounding errors', () => {
    expect(['0.29', '12.5', ' 7 ', '1.01'].map(parseHundredths)).toEqual([29, 1250, 700, 101]);
    for (const bad of ['', '1.005', '1,50', '-1', '1e3', 'abc']) expect(parseHundredths(bad)).toBeNaN();
  });

  it('makes a short code from the first letters', () => {
    expect(shortCode('Blue widget, large')).toBe('BWL');
    expect(shortCode('one two three four five')).toBe('OTTF');
    expect(shortCode('  ')).toBe('');
  });
});
