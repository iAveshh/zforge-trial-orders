// The one place that computes prices. Money is whole cents, tax rates are basis points (2000 = 20%).
import { FREE_SHIPPING_FROM_CENTS, HEAVY_SHIPPING_CENTS, HEAVY_WEIGHT_GRAMS, SHIPPING_CENTS } from './price.js';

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

/** Totals of an order, with the shipping charged on it (the shipping is part of the net). */
export interface OrderTotals extends Totals {
  shippingCents: number;
}

export function lineNetCents(line: PricedLine): number {
  return line.quantity * line.unitPriceCents;
}

/** Net of the goods on the lines, without shipping. */
export function goodsNetCents(lines: PricedLine[]): number {
  return lines.reduce((sum, line) => sum + lineNetCents(line), 0);
}

/**
 * The shipping the rule charges for these lines: none for an order without lines, the heavy rate when the goods
 * weigh more than 30 kg together (also from the free shipping threshold up), else free from the threshold and flat
 * below it.
 */
export function shippingChargeCents(lines: WeighedLine[]): number {
  if (lines.length === 0) return 0;
  const grams = lines.reduce((sum, line) => sum + line.quantity * line.weightGrams, 0);
  if (grams > HEAVY_WEIGHT_GRAMS) return HEAVY_SHIPPING_CENTS;
  return goodsNetCents(lines) >= FREE_SHIPPING_FROM_CENTS ? 0 : SHIPPING_CENTS;
}

/** Tax of one line, rounded half up. BigInt, because net times rate can pass the largest exact number. */
export function lineTaxCents(line: PricedLine): number {
  const net = lineNetCents(line);
  const tax = Number((BigInt(Math.abs(net)) * BigInt(line.taxRate) + 5000n) / 10000n);
  return Math.sign(net) * tax || 0;
}

/**
 * Totals of an order with the shipping given: the stored shipping of its invoice, or the rule's for its lines
 * when it has no invoice (null). Each line's tax is rounded before the lines are added; shipping has no tax.
 */
export function totalsOf(lines: WeighedLine[], invoiceShippingCents: number | null): OrderTotals {
  const shippingCents = invoiceShippingCents ?? shippingChargeCents(lines);
  const netCents = goodsNetCents(lines) + shippingCents;
  const taxCents = lines.reduce((sum, line) => sum + lineTaxCents(line), 0);
  return { netCents, taxCents, totalCents: netCents + taxCents, shippingCents };
}

/** The totals of an order that has no invoice: the shipping is the rule's for its lines. */
export function orderTotals(lines: WeighedLine[]): OrderTotals {
  return totalsOf(lines, null);
}
