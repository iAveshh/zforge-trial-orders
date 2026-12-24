import { describe, expect, it } from 'vitest';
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
});
