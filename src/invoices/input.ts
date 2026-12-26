import { invalid } from '../http/errors.js';
import { MAX_ID, type Fields } from '../http/input.js';

const MAX_INVOICES = 100;

/** 1 to 100 different invoice ids. */
export function readInvoiceIds(fields: Fields): number[] {
  const value = fields.invoiceIds;
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_INVOICES) {
    throw invalid(`Invoice ids must be a list of 1 to ${MAX_INVOICES}`);
  }
  const ids = value.filter((id): id is number => Number.isInteger(id) && id >= 1 && id <= MAX_ID);
  if (ids.length !== value.length) throw invalid('Each invoice id must be a positive whole number');
  if (new Set(ids).size !== ids.length) throw invalid('An invoice id is repeated');
  return ids;
}
