import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  FREE_SHIPPING_FROM_CENTS,
  goodsNetCents,
  lineNetCents,
  lineTaxCents,
  orderTotals,
  SHIPPING_CENTS,
  shippingChargeCents,
} from '../src/pricing/price.js';

interface Case {
  name: string;
  lines: { quantity: number; unit_price_cents: number; tax_rate: number }[];
  shipping_cents?: number;
  expected: { net_cents: number; tax_cents: number; total_cents: number };
}

const shared: { shipping_cents: number; cases: Case[] } = JSON.parse(
  readFileSync(new URL('../test-data/pricing-cases.json', import.meta.url), 'utf8'),
);

describe('pricing', () => {
  it('charges flat shipping of 7.50', () => {
    expect(SHIPPING_CENTS).toBe(750);
    expect(shared.shipping_cents).toBe(SHIPPING_CENTS);
  });

  it('computes one line', () => {
    const line = { quantity: 3, unitPriceCents: 199, taxRate: 2000 };
    expect(lineNetCents(line)).toBe(597);
    expect(lineTaxCents(line)).toBe(119);
  });

  it.each(shared.cases)('$name', ({ lines, expected, shipping_cents }) => {
    const totals = orderTotals(
      lines.map((line) => ({ quantity: line.quantity, unitPriceCents: line.unit_price_cents, taxRate: line.tax_rate })),
    );
    expect(totals).toEqual({
      netCents: expected.net_cents,
      taxCents: expected.tax_cents,
      totalCents: expected.total_cents,
      shippingCents: shipping_cents ?? shared.shipping_cents,
    });
  });
});

describe('free shipping from 100.00 net', () => {
  it('has its threshold at 10000 cents', () => {
    expect(FREE_SHIPPING_FROM_CENTS).toBe(10000);
  });

  it.each([
    { goods: 9999, taxRate: 0, shipping: 750, tax: 0 },
    { goods: 10000, taxRate: 0, shipping: 0, tax: 0 },
    { goods: 10001, taxRate: 0, shipping: 0, tax: 0 },
    { goods: 9999, taxRate: 2000, shipping: 750, tax: 2000 },
    { goods: 10000, taxRate: 2000, shipping: 0, tax: 2000 },
    { goods: 10001, taxRate: 2000, shipping: 0, tax: 2000 },
  ])('goods $goods at tax rate $taxRate ship for $shipping', ({ goods, taxRate, shipping, tax }) => {
    const lines = [{ quantity: 1, unitPriceCents: goods, taxRate }];
    expect(goodsNetCents(lines)).toBe(goods);
    expect(shippingChargeCents(lines)).toBe(shipping);
    expect(orderTotals(lines)).toEqual({
      netCents: goods + shipping,
      taxCents: tax,
      totalCents: goods + shipping + tax,
      shippingCents: shipping,
    });
  });

  it('counts a line with an agreed unit price at that price', () => {
    // The agreed price is the unit price of the line; the rule sees only the unit price.
    const lines = [{ quantity: 2, unitPriceCents: 5000, taxRate: 0 }];
    expect(shippingChargeCents(lines)).toBe(0);
    expect(orderTotals(lines).netCents).toBe(10000);
  });
});
