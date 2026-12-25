// The one place that computes prices. Money is whole cents, tax rates are basis points (2000 = 20%).
import { FREE_SHIPPING_FROM_CENTS, SHIPPING_CENTS } from './price.js';

export interface PricedLine {
  quantity: number;
  unitPriceCents: number;
  taxRate: number;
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

/** The shipping the rule charges for these lines: free from the threshold, flat below it. */
export function shippingChargeCents(lines: PricedLine[]): number {
  return goodsNetCents(lines) >= FREE_SHIPPING_FROM_CENTS ? 0 : SHIPPING_CENTS;
}

/** Tax of one line, rounded half up. BigInt, because net times rate can pass the largest exact number. */
export function lineTaxCents(line: PricedLine): number {
  const net = lineNetCents(line);
  const tax = Number((BigInt(Math.abs(net)) * BigInt(line.taxRate) + 5000n) / 10000n);
  return Math.sign(net) * tax || 0;
}

<<<<<<< 5471b3dc7763a58f971a3286520b13a6ad1dc665
/**
 * Totals of an order with the shipping given: the stored shipping of its invoice, or the rule's for its lines
 * when it has no invoice (null). Each line's tax is rounded before the lines are added; shipping has no tax.
 */
export function totalsOf(lines: PricedLine[], invoiceShippingCents: number | null): OrderTotals {
  const shippingCents = invoiceShippingCents ?? shippingChargeCents(lines);
  const netCents = goodsNetCents(lines) + shippingCents;
=======
/** Each line's tax is rounded before the lines are added. */
export function orderTotals(lines: PricedLine[]): Totals {
  const shipping = lines.length > 0 ? SHIPPING_CENTS : 0;
  const netCents = lines.reduce((sum, line) => sum + lineNetCents(line), shipping);
>>>>>>> 1cfffac606910f4b1753f888baaadf3d626b58b1
  const taxCents = lines.reduce((sum, line) => sum + lineTaxCents(line), 0);
  return { netCents, taxCents, totalCents: netCents + taxCents, shippingCents };
}

/** The totals of an order that has no invoice: the shipping is the rule's for its lines. */
export function orderTotals(lines: PricedLine[]): OrderTotals {
  return totalsOf(lines, null);
}
