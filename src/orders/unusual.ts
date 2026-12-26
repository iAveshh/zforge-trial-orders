import type { OrderLine } from './store.js';

/** A draft quantity is unusually large when it is more than this many times the largest earlier quantity. */
const FACTOR = 10;

export interface UnusualQuantity {
  code: string;
  /** The draft's lines of the product, added up. */
  quantity: number;
  largestBefore: number;
}

/**
 * The products of a draft with an unusually large quantity, in the order of their first line. `largestBefore` is
 * the largest quantity of one product on one earlier order of the customer; null (no earlier order) finds nothing.
 */
export function unusualQuantities(
  lines: Pick<OrderLine, 'productId' | 'code' | 'quantity'>[],
  largestBefore: number | null,
): UnusualQuantity[] {
  if (largestBefore === null) return [];
  const products = new Map<number, { code: string; quantity: number }>();
  for (const { productId, code, quantity } of lines) {
    products.set(productId, { code, quantity: (products.get(productId)?.quantity ?? 0) + quantity });
  }
  return [...products.values()]
    .filter((product) => product.quantity > FACTOR * largestBefore)
    .map((product) => ({ ...product, largestBefore }));
}
