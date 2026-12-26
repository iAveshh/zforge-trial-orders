import { invalid } from '../http/errors.js';
import { MAX_ID, readText, readWhole, type Fields } from '../http/input.js';

export const MAX_QUANTITY = 100_000;

/** Where an order came from. */
export const SOURCES = ['phone', 'email', 'web'] as const;
export type Source = (typeof SOURCES)[number];

/** The source of a new order: phone when it is left out or null, one of SOURCES otherwise. */
export function readSource(fields: Fields): Source {
  const value = fields.source ?? null;
  if (value === null) return 'phone';
  if (typeof value === 'string' && (SOURCES as readonly string[]).includes(value)) return value as Source;
  throw invalid(`Source must be one of ${SOURCES.join(', ')}`);
}

export const readNewOrder = (fields: Fields) => ({
  customerId: readWhole(fields, 'customerId', 'Customer', { min: 1, max: MAX_ID }),
  note: readText(fields, 'note', 'Note', { max: 500, optional: true }),
  deliveryNote: readText(fields, 'deliveryNote', 'Delivery note', { max: 200, optional: true }) || null,
  discountCode: readText(fields, 'discountCode', 'Discount code', { max: 20, optional: true }),
  source: readSource(fields),
});

/**
 * The new note of an order: it must be sent, and it may be empty. A browser sends the line breaks of a textarea
 * as \r\n but counts each as one character for maxlength, so they become \n before the limit is applied.
 */
export function readNoteChange(fields: Fields): string {
  const { note } = fields;
  if (typeof note !== 'string') throw invalid('Note must be text');
  return readText({ note: note.replace(/\r\n/g, '\n') }, 'note', 'Note', { max: 500, optional: true });
}

export const readLine = (fields: Fields) => ({
  productId: readWhole(fields, 'productId', 'Product', { min: 1, max: MAX_ID }),
  quantity: readWhole(fields, 'quantity', 'Quantity', { min: 1, max: MAX_QUANTITY }),
});

export const readLineId = (fields: Fields) => readWhole(fields, 'lineId', 'Line', { min: 1, max: MAX_ID });

export const readShipment = (fields: Fields) => ({
  carrier: readText(fields, 'carrier', 'Carrier', { max: 100 }),
  trackingCode: readText(fields, 'trackingCode', 'Tracking code', { max: 100 }),
});
