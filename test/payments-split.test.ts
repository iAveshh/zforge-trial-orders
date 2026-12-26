import { describe, expect, it } from 'vitest';
import { splitAmount } from '../src/payments/split.js';

describe('splitAmount', () => {
  it('gives a tied cent to the earlier entry', () => {
    expect(splitAmount(10000, [10000, 10000, 10000])).toEqual([3334, 3333, 3333]);
    expect(splitAmount(1, [5000, 5000])).toEqual([1, 0]);
  });

  it('gives the cents left over to the largest remainders', () => {
    expect(splitAmount(5, [1, 2, 4])).toEqual([1, 1, 3]);
    expect(splitAmount(7, [1, 2, 4])).toEqual([1, 2, 4]);
  });

  it('stays exact at the largest safe amount', () => {
    const m = Number.MAX_SAFE_INTEGER;
    expect(splitAmount(m, [m, m])).toEqual([(m + 1) / 2, (m - 1) / 2]);
  });
});
