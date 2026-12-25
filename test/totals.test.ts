import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  goodsNetCents,
  lineNetCents,
  lineTaxCents,
  orderTotals,
  shippingChargeCents,
} from '../src/pricing/totals.js';

interface Case {
  name: string;
  lines: { quantity: number; unit_price_cents: number; tax_rate: number }[];
  shipping_cents?: number;
  expected: { net_cents: number; tax_cents: number; total_cents: number };
}

const shared: { shipping_cents: number; cases: Case[] } = JSON.parse(
  readFileSync(new URL('../test-data/pricing-cases.json', import.meta.url), 'utf8'),
);

describe('totals', () => {
  it('computes one line', () => {
    const line = { quantity: 3, unitPriceCents: 199, taxRate: 2000 };
    expect(lineNetCents(line)).toBe(597);
    expect(lineTaxCents(line)).toBe(119);
  });

<<<<<<< 5471b3dc7763a58f971a3286520b13a6ad1dc665
  it.each(shared.cases)('$name', ({ lines, expected, shipping_cents }) => {
=======
  it('charges no shipping and no tax on an order without lines', () => {
    expect(orderTotals([])).toEqual({ netCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('adds shipping once to an order with one line', () => {
    const totals = orderTotals([{ quantity: 1, unitPriceCents: 1000, taxRate: 2000 }]);
    expect(totals).toEqual({ netCents: 1750, taxCents: 200, totalCents: 1950 });
  });

  it.each(shared.cases)('$name', ({ lines, expected }) => {
>>>>>>> 1cfffac606910f4b1753f888baaadf3d626b58b1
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
