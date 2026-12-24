import { describe, expect, it } from 'vitest';
import { buildReturnsRows, type ReturnsEntry } from '../src/reports/store.js';
import { returnRefundCents } from '../src/returns/refund.js';

/** One returned line as the report query gives it; the fields not given take the values of the rounding cases. */
function entry(fields: Partial<ReturnsEntry> & Pick<ReturnsEntry, 'returnId' | 'orderLineId'>): ReturnsEntry {
  return {
    condition: 'unopened',
    productId: 1,
    code: 'A-1',
    name: 'Alpha',
    quantity: 1,
    unitPriceCents: 333,
    taxRate: 2000,
    ...fields,
  };
}

describe('returns report rows', () => {
  it('counts unopened and damaged pieces of a product separately, across returns', () => {
    const rows = buildReturnsRows([
      entry({ returnId: 1, orderLineId: 1, condition: 'unopened', quantity: 2 }),
      entry({ returnId: 2, orderLineId: 1, condition: 'damaged', quantity: 1 }),
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ productId: 1, code: 'A-1', unopened: 2, damaged: 1 });
  });

  it('leaves out a product that has no returned lines', () => {
    const rows = buildReturnsRows([entry({ returnId: 1, orderLineId: 1, productId: 2, code: 'B-1' })]);
    expect(rows.map((row) => row.productId)).toEqual([2]);
  });

  it('puts a larger total first, then equal totals in code order', () => {
    const rows = buildReturnsRows([
      entry({ returnId: 1, orderLineId: 1, productId: 1, code: 'B-EQUAL', quantity: 2 }),
      entry({ returnId: 1, orderLineId: 2, productId: 2, code: 'A-EQUAL', quantity: 2 }),
      entry({ returnId: 1, orderLineId: 3, productId: 3, code: 'Z-BIG', quantity: 3 }),
      entry({ returnId: 1, orderLineId: 4, productId: 4, code: 'A-SMALL', quantity: 1 }),
    ]);
    expect(rows.map((row) => row.code)).toEqual(['Z-BIG', 'A-EQUAL', 'B-EQUAL', 'A-SMALL']);
  });

  it('prices the second return after the first one, so the two refunds add up to 799, not 800', () => {
    const rows = buildReturnsRows([
      entry({ returnId: 1, orderLineId: 1 }),
      entry({ returnId: 2, orderLineId: 1 }),
    ]);
    expect(returnRefundCents([{ orderLineId: 1, unitPriceCents: 333, taxRate: 2000, before: 0, requested: 1 }])).toBe(400);
    expect(rows[0]!.refundCents).toBe(799);
  });

  it('gives the same refund for a line named twice in one return as for one entry of double quantity', () => {
    const twice = buildReturnsRows([
      entry({ returnId: 1, orderLineId: 1 }),
      entry({ returnId: 1, orderLineId: 1 }),
    ]);
    const once = buildReturnsRows([entry({ returnId: 1, orderLineId: 1, quantity: 2 })]);
    const sameEntries = returnRefundCents([
      { orderLineId: 1, unitPriceCents: 333, taxRate: 2000, before: 0, requested: 1 },
      { orderLineId: 1, unitPriceCents: 333, taxRate: 2000, before: 0, requested: 1 },
    ]);
    expect(twice[0]!.refundCents).toBe(799);
    expect(twice[0]!.refundCents).toBe(sameEntries);
    expect(twice[0]!.refundCents).toBe(once[0]!.refundCents);
  });

  it('sums the refunds of a product whose lines are in two returns to the returnRefundCents of each return', () => {
    const rows = buildReturnsRows([
      entry({ returnId: 1, orderLineId: 1, quantity: 1 }),
      entry({ returnId: 2, orderLineId: 2, quantity: 2 }),
    ]);
    const expected =
      returnRefundCents([{ orderLineId: 1, unitPriceCents: 333, taxRate: 2000, before: 0, requested: 1 }]) +
      returnRefundCents([{ orderLineId: 2, unitPriceCents: 333, taxRate: 2000, before: 0, requested: 2 }]);
    expect(rows[0]!.refundCents).toBe(expected);
  });

  it('does not depend on the order of the input entries', () => {
    const entries = [
      entry({ returnId: 2, orderLineId: 1, condition: 'damaged' }),
      entry({ returnId: 1, orderLineId: 1, condition: 'unopened' }),
    ];
    expect(buildReturnsRows(entries)).toEqual(buildReturnsRows([...entries].reverse()));
  });

  it('refuses a line whose entries disagree on price', () => {
    expect(() =>
      buildReturnsRows([entry({ returnId: 1, orderLineId: 1 }), entry({ returnId: 1, orderLineId: 1, unitPriceCents: 100 })]),
    ).toThrow();
  });
});
