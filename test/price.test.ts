import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHIPPING_CENTS } from '../src/pricing/price.js';

const shared: { shipping_cents: number } = JSON.parse(
  readFileSync(new URL('../test-data/pricing-cases.json', import.meta.url), 'utf8'),
);

describe('pricing', () => {
  it('charges flat shipping of 7.50', () => {
    expect(SHIPPING_CENTS).toBe(750);
    expect(shared.shipping_cents).toBe(SHIPPING_CENTS);
  });
});
