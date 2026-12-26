import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const README = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const API = readFileSync(new URL('../docs/api.md', import.meta.url), 'utf8');

describe('documentation of the customer import', () => {
  it('says how to run it', () => {
    expect(README).toContain('node scripts/import-customers.mjs');
  });
});

describe('documentation of the shipping', () => {
  it('states the free shipping rule of 100.00 net in the README, and no longer the flat 7.50', () => {
    expect(README).toContain('100.00');
    expect(README).not.toContain('Shipping is 7.50 for each order');
  });

  it('shows the camelCase shippingCents of an invoice in the API document, consistent with its totals', () => {
    // The example invoice has goods of 25.00 net (2 at 12.50), so 7.50 shipping: 32.50 net.
    expect(API).toContain('"shippingCents": 750');
    expect(API).toContain('"netCents": 3250');
    expect(API).not.toContain('shipping_cents');
  });
});
