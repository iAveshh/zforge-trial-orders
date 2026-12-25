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

  it('charges no shipping and no tax on an order without lines', () => {
    expect(orderTotals([])).toEqual({ netCents: 0, taxCents: 0, totalCents: 0, shippingCents: 0 });
  });

  it('adds shipping once to an order with one line', () => {
    const totals = orderTotals([{ quantity: 1, unitPriceCents: 1000, taxRate: 2000, weightGrams: 0 }]);
    expect(totals).toEqual({ netCents: 1750, taxCents: 200, totalCents: 1950, shippingCents: 750 });
  });

  it.each(shared.cases)('$name', ({ lines, expected, shipping_cents }) => {
    const totals = orderTotals(
      lines.map((line) => ({
        quantity: line.quantity,
        unitPriceCents: line.unit_price_cents,
        taxRate: line.tax_rate,
        weightGrams: 0,
      })),
    );
    expect(totals).toEqual({
      netCents: expected.net_cents,
      taxCents: expected.tax_cents,
      totalCents: expected.total_cents,
      shippingCents: shipping_cents ?? shared.shipping_cents,
    });
  });

  describe('heavy orders', () => {
    const line = (quantity: number, weightGrams: number) => ({ quantity, unitPriceCents: 100, taxRate: 2000, weightGrams });

    it('charges 7.50 up to and including 30,000 g', () => {
      expect(shippingChargeCents([line(1, 30000)])).toBe(750);
    });

    it('charges nothing without lines', () => {
      expect(shippingChargeCents([])).toBe(0);
    });

    it('charges 15.00 above 30,000 g', () => {
      expect(shippingChargeCents([line(1, 30001)])).toBe(1500);
    });

    it('charges 15.00 above 30,000 g also when the goods cost 100.00 or more', () => {
      expect(shippingChargeCents([{ ...line(1, 30001), unitPriceCents: 20000 }])).toBe(1500);
      expect(shippingChargeCents([{ ...line(1, 30000), unitPriceCents: 20000 }])).toBe(0);
    });

    it('adds the weight of all the lines, quantity times weight', () => {
      expect(shippingChargeCents([line(2, 15000), line(1, 1)])).toBe(1500);
      expect(shippingChargeCents([line(2, 15000)])).toBe(750);
    });

    it('takes the shipping of 15.00 into the net, and tax only on the goods', () => {
      const totals = orderTotals([line(1, 30001)]);
      // goods 100 (tax 20 at 20 percent) + shipping 1500 = net 1600; total 1620
      expect(totals).toEqual({ netCents: 1600, taxCents: 20, totalCents: 1620, shippingCents: 1500 });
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
    const lines = [{ quantity: 1, unitPriceCents: goods, taxRate, weightGrams: 0 }];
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
    const lines = [{ quantity: 2, unitPriceCents: 5000, taxRate: 0, weightGrams: 0 }];
    expect(shippingChargeCents(lines)).toBe(0);
    expect(orderTotals(lines).netCents).toBe(10000);
  });
});
