import { describe, expect, it } from 'vitest';
import { refund } from '../src/payments/provider.js';

describe('refund stand-in', () => {
  it('succeeds with a reference, and gives each refund its own reference', async () => {
    const first = await refund(799);
    const second = await refund(799);
    expect(first).toEqual({ status: 'succeeded', reference: expect.stringMatching(/^ref_/) });
    expect(second.status).toBe('succeeded');
    expect(second.reference).not.toBe(first.reference);
  });
});
