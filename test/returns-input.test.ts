import { describe, expect, it } from 'vitest';
import { AppError } from '../src/http/errors.js';
import { MAX_ID } from '../src/http/input.js';
import { readReturn } from '../src/returns/input.js';

const valid = { condition: 'unopened', lines: [{ lineId: 1, quantity: 2 }] };

function refusal(fields: unknown): AppError {
  try {
    readReturn(fields as Record<string, unknown>);
  } catch (error) {
    return error as AppError;
  }
  throw new Error('the body was accepted');
}

describe('return body check', () => {
  it('reads a valid body with unopened or damaged goods', () => {
    expect(readReturn(valid)).toEqual({ condition: 'unopened', lines: [{ lineId: 1, quantity: 2 }] });
    expect(readReturn({ ...valid, condition: 'damaged' }).condition).toBe('damaged');
  });

  it('refuses the old field state, which is not read any more (AC3)', () => {
    const error = refusal({ state: 'damaged', lines: valid.lines });
    expect(error).toBeInstanceOf(AppError);
    expect(error.status).toBe(400);
    expect(error.code).toBe('invalid_input');
  });

  it('refuses a condition other than unopened or damaged, with the message of the spec (AC3)', () => {
    const error = refusal({ ...valid, condition: 'lost' });
    expect(error.status).toBe(400);
    expect(error.code).toBe('invalid_input');
    expect(error.message).toBe('Condition must be unopened or damaged');
  });

  it.each([
    ['a JSON array body', []],
    ['a body without condition', { lines: valid.lines }],
    ['a condition of refund', { ...valid, condition: 'refund' }],
    ['lines that is not an array', { ...valid, lines: { lineId: 1, quantity: 1 } }],
    ['a line that is not an object', { ...valid, lines: [5] }],
    ['a line that is an array', { ...valid, lines: [[1, 1]] }],
    ['a lineId that is a fraction', { ...valid, lines: [{ lineId: 1.5, quantity: 1 }] }],
    ['a lineId above the largest id', { ...valid, lines: [{ lineId: MAX_ID + 1, quantity: 1 }] }],
    ['a quantity that is text', { ...valid, lines: [{ lineId: 1, quantity: '2' }] }],
    ['a quantity above the largest id', { ...valid, lines: [{ lineId: 1, quantity: MAX_ID + 1 }] }],
  ])('refuses %s with 400 invalid_input', (_name, fields) => {
    const error = refusal(fields);
    expect(error).toBeInstanceOf(AppError);
    expect(error.status).toBe(400);
    expect(error.code).toBe('invalid_input');
  });

  it('lets zero and negative numbers through to the rules, which refuse them with 409', () => {
    expect(readReturn({ ...valid, lines: [{ lineId: 1, quantity: 0 }] }).lines).toEqual([{ lineId: 1, quantity: 0 }]);
    expect(readReturn({ ...valid, lines: [{ lineId: 1, quantity: -1 }] }).lines).toEqual([{ lineId: 1, quantity: -1 }]);
    expect(readReturn({ ...valid, lines: [{ lineId: 0, quantity: 1 }] }).lines).toEqual([{ lineId: 0, quantity: 1 }]);
  });
});
