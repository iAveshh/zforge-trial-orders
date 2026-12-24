import { describe, expect, it } from 'vitest';
import { canMove, STATUSES } from '../src/orders/status.js';

describe('order status', () => {
  it('allows only the listed moves', () => {
    const moves = STATUSES.flatMap((from) => STATUSES.filter((to) => canMove(from, to)).map((to) => `${from}>${to}`));
    expect(moves).toEqual(['draft>placed', 'draft>cancelled', 'placed>shipped', 'placed>cancelled']);
  });
});
