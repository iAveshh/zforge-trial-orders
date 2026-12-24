import { invalid } from '../http/errors.js';
import { MAX_ID, readWhole, type Fields } from '../http/input.js';

/** The most pieces a warehouse may hold after a transfer. */
export const MAX_QUANTITY = 1_000_000;

export interface Transfer {
  productId: number;
  fromWarehouseId: number;
  toWarehouseId: number;
  quantity: number;
}

/** A transfer request: the product, the two warehouses and the pieces to move. */
export function readTransfer(fields: Fields): Transfer {
  const productId = readWhole(fields, 'productId', 'productId', { min: 1, max: MAX_ID });
  const fromWarehouseId = readWhole(fields, 'fromWarehouseId', 'fromWarehouseId', { min: 1, max: MAX_ID });
  const toWarehouseId = readWhole(fields, 'toWarehouseId', 'toWarehouseId', { min: 1, max: MAX_ID });
  const quantity = readWhole(fields, 'quantity', 'quantity', { min: 1, max: MAX_QUANTITY });
  if (fromWarehouseId === toWarehouseId) throw invalid('From and to must be different warehouses');
  return { productId, fromWarehouseId, toWarehouseId, quantity };
}
