import { describe, expect, it } from 'vitest';
import { formatCents, parseHundredths } from '../src/shared/text.js';

describe('text helpers', () => {
  it('writes cents as an amount', () => {
    expect([0, 5, 750, 123456, -205].map(formatCents)).toEqual(['0.00', '0.05', '7.50', '1234.56', '-2.05']);
  });

  it('reads an amount without rounding errors', () => {
    expect(['0.29', '12.5', ' 7 ', '1.01'].map(parseHundredths)).toEqual([29, 1250, 700, 101]);
    for (const bad of ['', '1.005', '1,50', '-1', '1e3', 'abc']) expect(parseHundredths(bad)).toBeNaN();
  });
});
