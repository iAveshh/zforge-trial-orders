import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lineNetCents, lineTaxCents, orderTotals } from '../src/pricing/totals.js';

interface Case {
  name: string;
  lines: { quantity: number; unit_price_cents: number; tax_rate: number }[];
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
    expect(orderTotals([])).toEqual({ netCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('adds shipping once to an order with one line', () => {
    const totals = orderTotals([{ quantity: 1, unitPriceCents: 1000, taxRate: 2000 }]);
    expect(totals).toEqual({ netCents: 1750, taxCents: 200, totalCents: 1950 });
  });

  it.each(shared.cases)('$name', ({ lines, expected }) => {
    const totals = orderTotals(
      lines.map((line) => ({ quantity: line.quantity, unitPriceCents: line.unit_price_cents, taxRate: line.tax_rate })),
    );
    expect(totals).toEqual({
      netCents: expected.net_cents,
      taxCents: expected.tax_cents,
      totalCents: expected.total_cents,
    });
  });
});
