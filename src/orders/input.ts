import { MAX_ID, readText, readWhole, type Fields } from '../http/input.js';

export const MAX_QUANTITY = 100_000;

export const readNewOrder = (fields: Fields) => ({
  customerId: readWhole(fields, 'customerId', 'Customer', { min: 1, max: MAX_ID }),
  note: readText(fields, 'note', 'Note', { max: 500, optional: true }),
  deliveryNote: readText(fields, 'deliveryNote', 'Delivery note', { max: 200, optional: true }) || null,
  discountCode: readText(fields, 'discountCode', 'Discount code', { max: 20, optional: true }),
});

export const readLine = (fields: Fields) => ({
  productId: readWhole(fields, 'productId', 'Product', { min: 1, max: MAX_ID }),
  quantity: readWhole(fields, 'quantity', 'Quantity', { min: 1, max: MAX_QUANTITY }),
});

export const readShipment = (fields: Fields) => ({
  carrier: readText(fields, 'carrier', 'Carrier', { max: 100 }),
  trackingCode: readText(fields, 'trackingCode', 'Tracking code', { max: 100 }),
});
