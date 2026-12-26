import { invalid } from '../http/errors.js';
import { readText, type Fields } from '../http/input.js';

/** 13 digits whose sum, weighted 1, 3, 1, 3 and so on (the last digit included), is a multiple of 10. */
export function isEan13(text: string): boolean {
  if (!/^[0-9]{13}$/.test(text)) return false;
  const sum = [...text].reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return sum % 10 === 0;
}

/** The barcode of a request, trimmed; null when it is missing, null or blank. */
export function readBarcode(fields: Fields): string | null {
  const text = readText(fields, 'barcode', 'Barcode', { optional: true });
  if (!text) return null;
  if (!isEan13(text)) throw invalid('Barcode must be 13 digits with a correct check digit');
  return text;
}
