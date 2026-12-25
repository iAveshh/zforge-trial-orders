// What a return pays back: the price and the tax of the returned pieces, never the shipping.
import { lineNetCents, lineTaxCents } from '../pricing/totals.js';

export interface RefundLine {
  orderLineId: number;
  unitPriceCents: number;
  taxRate: number;
  /** Pieces of this order line that came back before this return. */
  before: number;
  /** Pieces this return brings back. */
  requested: number;
}

/** Price plus tax of a number of pieces of one line. */
function paidCents(line: { unitPriceCents: number; taxRate: number }, quantity: number): number {
  const priced = { quantity, unitPriceCents: line.unitPriceCents, taxRate: line.taxRate };
  return lineNetCents(priced) + lineTaxCents(priced);
}

/**
 * The refund for `requested` pieces that come after `before` pieces of the line.
 * Taking the tax of the total and subtracting the tax of the earlier pieces means the
 * refunds of one line add up to exactly what was paid for it.
 */
export function lineRefundCents(
  line: { unitPriceCents: number; taxRate: number },
  before: number,
  requested: number,
): number {
  return paidCents(line, before + requested) - paidCents(line, before);
}

/**
 * The refund of one return. Its requests for one order line are added up first, so a line
 * named twice is priced once. Entries of one line must agree on the line data; otherwise
 * this throws instead of picking one of them.
 */
export function returnRefundCents(lines: RefundLine[]): number {
  const groups = new Map<number, { unitPriceCents: number; taxRate: number; before: number; requested: number }>();
  for (const line of lines) {
    const group = groups.get(line.orderLineId);
    if (!group) {
      groups.set(line.orderLineId, {
        unitPriceCents: line.unitPriceCents,
        taxRate: line.taxRate,
        before: line.before,
        requested: line.requested,
      });
      continue;
    }
    if (
      group.unitPriceCents !== line.unitPriceCents ||
      group.taxRate !== line.taxRate ||
      group.before !== line.before
    ) {
      throw new Error(
        `Order line ${line.orderLineId} has entries that disagree on price, tax rate or pieces returned before.`,
      );
    }
    group.requested += line.requested;
  }

  let total = 0;
  for (const [, group] of groups) {
    total += lineRefundCents(group, group.before, group.requested);
  }
  return total;
}
