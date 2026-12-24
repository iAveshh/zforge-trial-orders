import { describe, expect, it } from 'vitest';
import { AppError } from '../src/http/errors.js';
import { readTransfer } from '../src/transfers/input.js';

const valid = { productId: 1, fromWarehouseId: 1, toWarehouseId: 2, quantity: 10 };

/** Runs the reader and returns the AppError it throws; fails the test when it does not throw one. */
function refusal(fields: Record<string, unknown>): AppError {
  try {
    readTransfer(fields);
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error('the transfer was accepted');
}

describe('transfers input', () => {
  it('returns the four fields unchanged for valid input', () => {
    expect(readTransfer(valid)).toEqual({ productId: 1, fromWarehouseId: 1, toWarehouseId: 2, quantity: 10 });
  });

  it.each(['productId', 'fromWarehouseId', 'toWarehouseId', 'quantity'])('refuses a missing %s with invalid_input', (key) => {
    const fields: Record<string, unknown> = { ...valid };
    delete fields[key];
    const error = refusal(fields);
    expect(error.status).toBe(400);
    expect(error.code).toBe('invalid_input');
  });

  it('refuses a string where a number is expected', () => {
    const error = refusal({ ...valid, quantity: '1' });
    expect(error.code).toBe('invalid_input');
  });

  it.each([0, -1, 1.5, 1_000_001])('refuses a quantity of %s', (quantity) => {
    expect(refusal({ ...valid, quantity }).code).toBe('invalid_input');
  });

  it('refuses the same warehouse for from and to', () => {
    const error = refusal({ ...valid, fromWarehouseId: 2, toWarehouseId: 2 });
    expect(error.code).toBe('invalid_input');
    expect(error.message).toBe('From and to must be different warehouses');
  });

  it.each([0, 2147483648])('refuses a productId of %s', (productId) => {
    expect(refusal({ ...valid, productId }).code).toBe('invalid_input');
  });
});
