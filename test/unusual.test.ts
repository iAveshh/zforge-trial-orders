import { describe, expect, it } from 'vitest';
import { unusualQuantities } from '../src/orders/unusual.js';

const line = (productId: number, quantity: number) => ({ productId, code: `P-${productId}`, quantity });

describe('unusually large quantities of a draft', () => {
  it('names the product, the draft quantity and the largest earlier quantity above 10 times', () => {
    expect(unusualQuantities([line(1, 501)], 50)).toEqual([{ code: 'P-1', quantity: 501, largestBefore: 50 }]);
  });

  it('accepts exactly 10 times and less', () => {
    expect(unusualQuantities([line(1, 500)], 50)).toEqual([]);
    expect(unusualQuantities([line(1, 1)], 50)).toEqual([]);
  });

  it('adds up the lines of one product, and never different products', () => {
    expect(unusualQuantities([line(1, 300), line(2, 400), line(1, 201)], 50)).toEqual([
      { code: 'P-1', quantity: 501, largestBefore: 50 },
    ]);
  });

  it('lists each unusual product once, in the order of its first line', () => {
    expect(unusualQuantities([line(2, 600), line(1, 700), line(2, 1)], 50).map((found) => found.code)).toEqual([
      'P-2',
      'P-1',
    ]);
  });

  it('finds nothing for a customer with no earlier quantity', () => {
    expect(unusualQuantities([line(1, 100_000)], null)).toEqual([]);
  });
});
