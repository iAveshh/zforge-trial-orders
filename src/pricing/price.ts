// The one place that computes prices. Money is whole cents, tax rates are basis points (2000 = 20%).

/** Flat shipping, without tax, charged for each order with at least one line. */
export const SHIPPING_CENTS = 750;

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

export function lineNetCents(line: PricedLine): number {
  return line.quantity * line.unitPriceCents;
}

/** Tax of one line, rounded half up. BigInt, because net times rate can pass the largest exact number. */
export function lineTaxCents(line: PricedLine): number {
  const net = lineNetCents(line);
  const tax = Number((BigInt(Math.abs(net)) * BigInt(line.taxRate) + 5000n) / 10000n);
  return Math.sign(net) * tax || 0;
}

/** Each line's tax is rounded before the lines are added. */
export function orderTotals(lines: PricedLine[]): Totals {
  const shipping = lines.length > 0 ? SHIPPING_CENTS : 0;
  const netCents = lines.reduce((sum, line) => sum + lineNetCents(line), shipping);
  const taxCents = lines.reduce((sum, line) => sum + lineTaxCents(line), 0);
  return { netCents, taxCents, totalCents: netCents + taxCents };
}
