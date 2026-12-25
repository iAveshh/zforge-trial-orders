import { describe, expect, it } from 'vitest';
import { returnRefundCents } from '../src/returns/refund.js';
import { returnViolations, type ReturnCheck } from '../src/returns/rules.js';

const DAY = 24 * 60 * 60 * 1000;
const SHIPPED_AT = new Date('2026-12-01T10:00:00Z');

/** A return that the rules accept; each test changes one thing. */
function validReturn(change: Partial<ReturnCheck> = {}): ReturnCheck {
  return {
    order: { id: 1, status: 'shipped' },
    shippedAt: SHIPPED_AT,
    requestedAt: new Date(SHIPPED_AT.getTime() + DAY),
    lines: [{ orderLineId: 10, quantity: 1 }],
    orderLines: [{ id: 10, orderId: 1, quantity: 2, returnedQuantity: 0 }],
    ...change,
  };
}

describe('return rules', () => {
  it('accepts a valid return of a shipped order', () => {
    expect(returnViolations(validReturn())).toEqual([]);
  });

  it('refuses an order that is not shipped, and accepts a shipped one (AC3)', () => {
    expect(returnViolations(validReturn({ order: { id: 1, status: 'placed' } })).length).toBeGreaterThan(0);
    expect(returnViolations(validReturn({ order: { id: 1, status: 'shipped' } }))).toEqual([]);
  });

  it('accepts a request exactly 30 days after shipping and refuses 1 ms later (AC4)', () => {
    expect(returnViolations(validReturn({ requestedAt: new Date(SHIPPED_AT.getTime() + 30 * DAY) }))).toEqual([]);
    expect(
      returnViolations(validReturn({ requestedAt: new Date(SHIPPED_AT.getTime() + 30 * DAY + 1) })).length,
    ).toBeGreaterThan(0);
  });

  it('refuses a request before shipping, and an order with no shipment (AC5)', () => {
    expect(
      returnViolations(validReturn({ requestedAt: new Date(SHIPPED_AT.getTime() - 1) })).length,
    ).toBeGreaterThan(0);
    expect(returnViolations(validReturn({ shippedAt: null })).length).toBeGreaterThan(0);
  });

  it('refuses quantities that are not whole and above zero, and accepts 1 (AC6)', () => {
    for (const quantity of [0, -1, 1.5]) {
      expect(returnViolations(validReturn({ lines: [{ orderLineId: 10, quantity }] })).length).toBeGreaterThan(0);
    }
    expect(returnViolations(validReturn({ lines: [{ orderLineId: 10, quantity: 1 }] }))).toEqual([]);
  });

  it('refuses more than the pieces left to return, and accepts exactly the pieces left (AC7)', () => {
    const over = validReturn({
      lines: [{ orderLineId: 10, quantity: 2 }],
      orderLines: [{ id: 10, orderId: 1, quantity: 2, returnedQuantity: 1 }],
    });
    expect(returnViolations(over).length).toBeGreaterThan(0);
    const exact = validReturn({
      lines: [{ orderLineId: 10, quantity: 1 }],
      orderLines: [{ id: 10, orderId: 1, quantity: 2, returnedQuantity: 1 }],
    });
    expect(returnViolations(exact)).toEqual([]);
  });

  it('refuses a return that lists no order lines', () => {
    expect(returnViolations(validReturn({ lines: [] })).length).toBeGreaterThan(0);
  });

  it('adds up the same order line named twice before comparing (AC8)', () => {
    const twice = (returned: number) =>
      validReturn({
        lines: [
          { orderLineId: 10, quantity: 1 },
          { orderLineId: 10, quantity: 2 },
        ],
        orderLines: [{ id: 10, orderId: 1, quantity: 3, returnedQuantity: returned }],
      });
    expect(returnViolations(twice(1)).length).toBeGreaterThan(0);
    expect(returnViolations(twice(0))).toEqual([]);
    const equal = validReturn({
      lines: [
        { orderLineId: 10, quantity: 1 },
        { orderLineId: 10, quantity: 1 },
      ],
      orderLines: [{ id: 10, orderId: 1, quantity: 2, returnedQuantity: 0 }],
    });
    expect(returnViolations(equal)).toEqual([]);
  });

  it('refuses a line that belongs to another order (AC9)', () => {
    const other = validReturn({
      orderLines: [{ id: 10, orderId: 2, quantity: 2, returnedQuantity: 0 }],
    });
    expect(returnViolations(other).length).toBeGreaterThan(0);
  });

  it('refuses a return whose request or shipping time is not a valid date', () => {
    expect(returnViolations(validReturn({ requestedAt: new Date('not a date') })).length).toBeGreaterThan(0);
    expect(returnViolations(validReturn({ shippedAt: new Date('not a date') })).length).toBeGreaterThan(0);
  });
});

describe('return refund', () => {
  // Unit price 333 at tax rate 2000 (20%): one piece is 333 + 67 = 400, two are 666 + 133 = 799, three are 999 + 200 = 1199.
  const piece = { orderLineId: 1, unitPriceCents: 333, taxRate: 2000 };

  it('gives the price and tax of each piece, rounded per line (AC10, AC11)', () => {
    const first = returnRefundCents([{ ...piece, before: 0, requested: 1 }]);
    const second = returnRefundCents([{ ...piece, before: 1, requested: 1 }]);
    expect(first).toBe(400);
    expect(second).toBe(399);
    expect(first + second).toBe(799);
  });

  it('adds up exactly to the paid price and tax when a line comes back in parts (AC12)', () => {
    // Two pieces in one return, one more in a later return; the line's total is 1199.
    const firstReturn = returnRefundCents([{ ...piece, before: 0, requested: 2 }]);
    const secondReturn = returnRefundCents([{ ...piece, before: 2, requested: 1 }]);
    expect(firstReturn + secondReturn).toBe(1199);
    // A third return of the same line, which names the line twice, after one piece came back.
    // Its quantities are added before pricing: f(3) - f(1) = 1199 - 400 = 799.
    const third = returnRefundCents([
      { ...piece, before: 1, requested: 1 },
      { ...piece, before: 1, requested: 1 },
    ]);
    expect(third).toBe(799);
    expect(firstReturn + secondReturn).toBe(1199);
    // The series in one go: 400 (first piece), then 799 for the two pieces named twice.
    expect(returnRefundCents([{ ...piece, before: 0, requested: 1 }]) + third).toBe(1199);
    // A return that names the line twice with the same earlier pieces: quantities are added first.
    const named = returnRefundCents([
      { ...piece, before: 0, requested: 1 },
      { ...piece, before: 0, requested: 2 },
    ]);
    expect(named).toBe(1199);
  });

  it('gives the same refund whether the goods come back unopened or damaged (AC13)', () => {
    // The condition is not an input of the refund: an entry that carries a condition is priced the same,
    // because the function reads only the line data.
    const unopened = [{ ...piece, before: 0, requested: 2 }];
    const damaged = [{ ...piece, before: 0, requested: 2, condition: 'damaged' } as (typeof unopened)[number]];
    expect(returnRefundCents(unopened)).toBe(799);
    expect(returnRefundCents(damaged)).toBe(799);
  });

  it('refunds the lines only, with no shipping, for a return of every piece (AC14)', () => {
    const everything = [
      { ...piece, before: 0, requested: 2 },
      { orderLineId: 2, unitPriceCents: 100, taxRate: 1000, before: 0, requested: 1 },
    ];
    // 799 for the first line, 100 + 10 for the second; SHIPPING_CENTS (750) is not added.
    expect(returnRefundCents(everything)).toBe(909);
  });

  it('refunds only the price and tax of the pieces of a heavy order, not its 15.00 shipping (AC5)', () => {
    // The order's goods weigh more than 30 kg, so its shipping is 15.00; the refund never carries shipping.
    const heavy = [{ orderLineId: 1, unitPriceCents: 1000, taxRate: 2000, before: 0, requested: 1 }];
    // 1000 for the piece, 200 tax; no shipping
    expect(returnRefundCents(heavy)).toBe(1200);
  });

  it('refuses entries of one line that disagree on the line data', () => {
    expect(() =>
      returnRefundCents([
        { ...piece, before: 0, requested: 1 },
        { ...piece, before: 1, requested: 1 },
      ]),
    ).toThrow(/line 1/);
    expect(() =>
      returnRefundCents([
        { ...piece, before: 0, requested: 1 },
        { ...piece, unitPriceCents: 334, before: 0, requested: 1 },
      ]),
    ).toThrow(/line 1/);
  });
});
