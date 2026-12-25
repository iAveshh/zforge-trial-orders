// The one place that computes prices. Money is whole cents, tax rates are basis points (2000 = 20%).
import { HEAVY_SHIPPING_CENTS, HEAVY_WEIGHT_GRAMS, SHIPPING_CENTS } from './price.js';

export interface PricedLine {
  quantity: number;
  unitPriceCents: number;
  taxRate: number;
}

export interface WeighedLine extends PricedLine {
  weightGrams: number;
}

export interface Totals {
  netCents: number;
  taxCents: number;
  totalCents: number;
}

export function lineNetCents(line: PricedLine): number {
  return line.quantity * line.unitPriceCents;
}

/** Tax of one line, rounded half up. BigInt, because net times rate can pass the largest exact number. */
export function lineTaxCents(line: PricedLine): number {
  const net = lineNetCents(line);
  const tax = Number((BigInt(Math.abs(net)) * BigInt(line.taxRate) + 5000n) / 10000n);
  return Math.sign(net) * tax || 0;
}

/** The shipping of an order: none without lines, and the heavy rate when its goods weigh more than 30 kg together. */
export function shippingCents(lines: WeighedLine[]): number {
  if (lines.length === 0) return 0;
  const grams = lines.reduce((sum, line) => sum + line.quantity * line.weightGrams, 0);
  return grams > HEAVY_WEIGHT_GRAMS ? HEAVY_SHIPPING_CENTS : SHIPPING_CENTS;
}

/** Each line's tax is rounded before the lines are added. */
export function orderTotals(lines: WeighedLine[]): Totals {
  const netCents = lines.reduce((sum, line) => sum + lineNetCents(line), shippingCents(lines));
  const taxCents = lines.reduce((sum, line) => sum + lineTaxCents(line), 0);
  return { netCents, taxCents, totalCents: netCents + taxCents };
}
