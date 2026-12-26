import { describe, expect, it } from 'vitest';
import { formatCents, formatListPrice, formatWeight, parseHundredths, shortCode } from '../src/shared/text.js';

describe('text helpers', () => {
  it('writes a weight below 1000 g in grams', () => {
    expect([0, 900, 999].map(formatWeight)).toEqual(['0 g', '900 g', '999 g']);
  });

  it('writes a weight of 1000 g and more in kilograms with one decimal, rounded half up', () => {
    expect([1000, 1150, 1200, 1249, 1250, 1950, 10_000_000].map(formatWeight)).toEqual([
      '1.0 kg',
      '1.2 kg',
      '1.2 kg',
      '1.2 kg',
      '1.3 kg',
      '2.0 kg',
      '10000.0 kg',
    ]);
  });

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
